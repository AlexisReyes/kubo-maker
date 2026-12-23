import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  MAINTENANCE_KINDS,
  MAINTENANCE_STATUSES,
  MAINTENANCE_STATUS_SOON,
  countMaintenanceReminders,
  evaluateMaintenanceSchedule,
  sortMaintenanceSchedules,
  summarizeRollUsage,
  type ConsumptionSample,
  type MaintenanceKind,
  type MaintenanceScheduleView,
  type MaintenanceStatus,
} from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import { apiError } from "../http/api-error";
import { PrismaService } from "../prisma/prisma.service";
import { parseUuid } from "../http/validation";
import type { AuthenticatedUser } from "../security/authenticated-request";

export type MaintenanceListQuery = {
  status?: string;
  limit: number;
  offset: number;
};

@Injectable()
export class MaintenanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(query: MaintenanceListQuery): Promise<{
    schedules: MaintenanceScheduleView[];
    reminders: { overdue: number; soon: number };
    total: number;
    limit: number;
    offset: number;
  }> {
    await this.ensureSchedules();
    const printers = await this.prisma.client.printer.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      include: { maintenanceSchedules: true },
    });
    const activeIds = printers.map((printer) => printer.id);
    const consumptions =
      activeIds.length === 0
        ? []
        : await this.prisma.client.materialConsumption.findMany({
            where: { productionJob: { printerId: { in: activeIds } } },
            include: {
              productionJob: { select: { printerId: true } },
              materialLot: { include: { material: { select: { materialType: true } } } },
            },
          });

    const samplesByPrinter = new Map<string, ConsumptionSample[]>();
    for (const row of consumptions) {
      const printerId = row.productionJob.printerId;
      if (!printerId) continue;
      const current = samplesByPrinter.get(printerId) ?? [];
      current.push({
        quantityG: Number(row.quantityG),
        materialType: row.materialLot.material.materialType,
        consumedAt: row.createdAt,
      });
      samplesByPrinter.set(printerId, current);
    }

    const soonDays = await this.warningDays(this.prisma.client);
    const today = new Date();
    const schedules: MaintenanceScheduleView[] = [];
    for (const printer of printers) {
      for (const schedule of printer.maintenanceSchedules) {
        const kind = schedule.kind as MaintenanceKind;
        if (!MAINTENANCE_KINDS.includes(kind)) continue;
        const anchorAt = schedule.lastCompletedAt ?? printer.createdAt;
        const usage = summarizeRollUsage(samplesByPrinter.get(printer.id) ?? [], anchorAt);
        schedules.push(
          evaluateMaintenanceSchedule({
            id: schedule.id,
            printerId: printer.id,
            printerName: printer.name,
            kind,
            anchorAt,
            today,
            usage,
            soonDays,
          }),
        );
      }
    }

    const ordered = sortMaintenanceSchedules(schedules);
    const reminders = countMaintenanceReminders(ordered);
    const statusFilter = parseStatusFilter(query.status);
    const filtered =
      statusFilter === null ? ordered : ordered.filter((item) => item.status === statusFilter);
    const page = filtered.slice(query.offset, query.offset + query.limit);
    return {
      schedules: page,
      reminders,
      total: filtered.length,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async complete(actor: AuthenticatedUser, scheduleId: string): Promise<MaintenanceScheduleView> {
    const id = parseUuid(scheduleId, "Maintenance schedule");
    return this.prisma.client.$transaction(async (tx) => {
      const existing = await tx.printerMaintenanceSchedule.findUnique({
        where: { id },
        include: { printer: true },
      });
      if (!existing) throw apiError("not_found", "not_found", "Maintenance schedule does not exist.");
      if (!existing.printer.isActive) {
        throw apiError("conflict", "printer_inactive", "Printer is inactive.");
      }
      const kind = existing.kind as MaintenanceKind;
      if (!MAINTENANCE_KINDS.includes(kind)) {
        throw apiError("conflict", "invalid_maintenance_kind", "Maintenance kind is invalid.");
      }
      const completedAt = new Date();
      const updated = await tx.printerMaintenanceSchedule.update({
        where: { id },
        data: { lastCompletedAt: completedAt },
        include: { printer: true },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: "printer_maintenance.completed",
        entityType: "printer_maintenance_schedule",
        entityId: updated.id,
        previousData: {
          printerId: existing.printerId,
          kind: existing.kind,
          lastCompletedAt: existing.lastCompletedAt?.toISOString() ?? null,
        },
        newData: {
          printerId: updated.printerId,
          kind: updated.kind,
          lastCompletedAt: completedAt.toISOString(),
        },
      });
      const usage = summarizeRollUsage([], completedAt);
      return evaluateMaintenanceSchedule({
        id: updated.id,
        printerId: updated.printerId,
        printerName: updated.printer.name,
        kind,
        anchorAt: completedAt,
        today: completedAt,
        usage,
        soonDays: await this.warningDays(tx),
      });
    });
  }

  private async warningDays(client: Pick<Prisma.TransactionClient, "alertSettings">): Promise<number | null> {
    const settings = await client.alertSettings.findUnique({ where: { id: 1 } });
    return settings?.maintenanceSoonDays ?? null;
  }

  private async ensureSchedules(): Promise<void> {
    const printers = await this.prisma.client.printer.findMany({
      where: { isActive: true },
      select: { id: true, maintenanceSchedules: { select: { kind: true } } },
    });
    const rows: Array<{ printerId: string; kind: string }> = [];
    for (const printer of printers) {
      const present = new Set(printer.maintenanceSchedules.map((item) => item.kind));
      for (const kind of MAINTENANCE_KINDS) {
        if (!present.has(kind)) rows.push({ printerId: printer.id, kind });
      }
    }
    if (rows.length === 0) return;
    await this.prisma.client.printerMaintenanceSchedule.createMany({ data: rows, skipDuplicates: true });
  }
}

function parseStatusFilter(value: string | undefined): MaintenanceStatus | null {
  if (value === undefined || value === "") return MAINTENANCE_STATUS_SOON;
  if (value === "ALL") return null;
  if ((MAINTENANCE_STATUSES as readonly string[]).includes(value)) {
    return value as MaintenanceStatus;
  }
  throw apiError("bad_request", "validation", "Maintenance status is invalid.");
}
