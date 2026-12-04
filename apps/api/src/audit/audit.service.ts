import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { businessDayBounds } from "../commerce/business-time";
import { PrismaService } from "../prisma/prisma.service";
import { sanitize } from "../security/sanitize";
import type { AuditListQuery } from "./audit-query";

export type AuditEntry = {
  userId?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  previousData?: unknown;
  newData?: unknown;
};

type AuditWriter = Prisma.TransactionClient;

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(writer: AuditWriter, entry: AuditEntry): Promise<void> {
    await writer.auditLog.create({
      data: {
        userId: entry.userId ?? null,
        action: entry.action,
        entityType: entry.entityType ?? null,
        entityId: entry.entityId ?? null,
        previousData: this.jsonValue(entry.previousData),
        newData: this.jsonValue(entry.newData),
      },
    });
  }

  async list(input: AuditListQuery): Promise<{
    events: Array<{
      id: string;
      userId: string | null;
      action: string;
      entityType: string | null;
      entityId: string | null;
      previousData: unknown;
      newData: unknown;
      createdAt: Date;
    }>;
    total: number;
    actions: string[];
    entityTypes: string[];
    timeZone: string | null;
  }> {
    const where = this.where(input);
    const [total, events, actions, entityTypes] = await this.prisma.client.$transaction([
      this.prisma.client.auditLog.count({ where }),
      this.prisma.client.auditLog.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: input.limit,
        skip: input.offset,
      }),
      this.prisma.client.auditLog.findMany({
        distinct: ["action"],
        select: { action: true },
        orderBy: { action: "asc" },
      }),
      this.prisma.client.auditLog.findMany({
        where: { entityType: { not: null } },
        distinct: ["entityType"],
        select: { entityType: true },
        orderBy: { entityType: "asc" },
      }),
    ]);
    return {
      total,
      actions: actions.map((row) => row.action),
      entityTypes: entityTypes.flatMap((row) => (row.entityType ? [row.entityType] : [])),
      timeZone: this.displayZone(),
      events: events.map((event) => ({
        id: event.id,
        userId: event.userId,
        action: event.action,
        entityType: event.entityType,
        entityId: event.entityId,
        previousData: event.previousData,
        newData: event.newData,
        createdAt: event.createdAt,
      })),
    };
  }

  private displayZone(): string | null {
    const zone = process.env.KUBO_BUSINESS_TIMEZONE?.trim();
    if (!zone) return null;
    try {
      Intl.DateTimeFormat(undefined, { timeZone: zone });
      return zone;
    } catch {
      return null;
    }
  }

  private where(input: AuditListQuery): Prisma.AuditLogWhereInput {
    const createdAt = input.date ? businessDayBounds(input.date) : undefined;
    return {
      ...(input.action ? { action: input.action } : {}),
      ...(input.entityType ? { entityType: input.entityType } : {}),
      ...(createdAt ? { createdAt } : {}),
    };
  }

  private jsonValue(value: unknown): Prisma.InputJsonValue | undefined {
    if (value === undefined) {
      return undefined;
    }
    return sanitize(value) as Prisma.InputJsonValue;
  }
}
