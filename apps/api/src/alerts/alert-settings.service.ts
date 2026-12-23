import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  CALENDAR_SOON_DAYS_LONGER,
  CALENDAR_SOON_DAYS_WEEKLY,
  LOW_FINISHED_FREE_QUANTITY,
  LOW_MATERIAL_REMAINING_GRAMS,
  PERMISSION_FINISHED_INVENTORY_MANAGE,
  PERMISSION_INVENTORY_MANAGE,
  PERMISSION_PRODUCTION_MANAGE,
  hasPermission,
} from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import type { FinishedStockAlertInput } from "../http/alert-validation";
import { apiError } from "../http/api-error";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";

const SETTINGS_ID = 1;

type ScalarSettings = {
  finishedMinimum?: number | null;
  materialMinimumGrams?: number | null;
  maintenanceSoonDays?: number | null;
};

export type AlertSettingsView = {
  finishedStock: {
    defaultMinimum: number;
    minimum: number | null;
    categories: Array<{ id: string; name: string; minimum: number | null }>;
  } | null;
  materials: { defaultMinimumGrams: number; minimumGrams: number | null } | null;
  maintenance: { defaultSoonDays: { weekly: number; longer: number }; soonDays: number | null } | null;
};

@Injectable()
export class AlertSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Each block is `null` unless the actor manages that area. */
  async view(actor: AuthenticatedUser): Promise<AlertSettingsView> {
    const settings = await this.prisma.client.alertSettings.findUnique({ where: { id: SETTINGS_ID } });
    const managesStock = hasPermission(actor.permissions, PERMISSION_FINISHED_INVENTORY_MANAGE);
    const categories = managesStock
      ? await this.prisma.client.category.findMany({
          where: { OR: [{ isActive: true }, { lowStockMinimum: { not: null } }] },
          orderBy: { name: "asc" },
          select: { id: true, name: true, lowStockMinimum: true },
        })
      : [];
    return {
      finishedStock: managesStock
        ? {
            defaultMinimum: Number(LOW_FINISHED_FREE_QUANTITY),
            minimum: settings?.finishedMinimum ?? null,
            categories: categories.map((category) => ({
              id: category.id,
              name: category.name,
              minimum: category.lowStockMinimum,
            })),
          }
        : null,
      materials: hasPermission(actor.permissions, PERMISSION_INVENTORY_MANAGE)
        ? {
            defaultMinimumGrams: Number(LOW_MATERIAL_REMAINING_GRAMS),
            minimumGrams: settings?.materialMinimumGrams ?? null,
          }
        : null,
      maintenance: hasPermission(actor.permissions, PERMISSION_PRODUCTION_MANAGE)
        ? {
            defaultSoonDays: { weekly: CALENDAR_SOON_DAYS_WEEKLY, longer: CALENDAR_SOON_DAYS_LONGER },
            soonDays: settings?.maintenanceSoonDays ?? null,
          }
        : null,
    };
  }

  async updateFinishedStock(actor: AuthenticatedUser, input: FinishedStockAlertInput): Promise<AlertSettingsView> {
    await this.prisma.client.$transaction(async (tx) => {
      await this.saveScalars(tx, actor, { finishedMinimum: input.minimum });
      // A stable lock order keeps concurrent saves from deadlocking.
      for (const item of [...input.categories].sort((a, b) => a.categoryId.localeCompare(b.categoryId))) {
        const category = await tx.category.findUnique({ where: { id: item.categoryId } });
        if (!category) throw apiError("not_found", "not_found", "Category does not exist.");
        if (category.lowStockMinimum === item.minimum) continue;
        await tx.category.update({ where: { id: category.id }, data: { lowStockMinimum: item.minimum } });
        await this.audit.record(tx, {
          userId: actor.id,
          action: "alert_settings.category_updated",
          entityType: "category",
          entityId: category.id,
          previousData: { lowStockMinimum: category.lowStockMinimum },
          newData: { lowStockMinimum: item.minimum },
        });
      }
    });
    return this.view(actor);
  }

  async updateMaterials(actor: AuthenticatedUser, minimumGrams: number | null): Promise<AlertSettingsView> {
    await this.prisma.client.$transaction((tx) =>
      this.saveScalars(tx, actor, { materialMinimumGrams: minimumGrams }),
    );
    return this.view(actor);
  }

  async updateMaintenance(actor: AuthenticatedUser, soonDays: number | null): Promise<AlertSettingsView> {
    await this.prisma.client.$transaction((tx) => this.saveScalars(tx, actor, { maintenanceSoonDays: soonDays }));
    return this.view(actor);
  }

  private async saveScalars(tx: Prisma.TransactionClient, actor: AuthenticatedUser, changes: ScalarSettings) {
    const current = await tx.alertSettings.findUnique({ where: { id: SETTINGS_ID } });
    const keys = Object.keys(changes) as Array<keyof ScalarSettings>;
    if (keys.every((key) => (current?.[key] ?? null) === changes[key])) return;
    await tx.alertSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID, ...changes },
      update: changes,
    });
    await this.audit.record(tx, {
      userId: actor.id,
      action: "alert_settings.updated",
      entityType: "alert_settings",
      previousData: Object.fromEntries(keys.map((key) => [key, current?.[key] ?? null])),
      newData: changes,
    });
  }
}
