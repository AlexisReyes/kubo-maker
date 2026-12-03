import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { sanitize } from "../security/sanitize";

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

  async list(): Promise<{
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
  }> {
    const events = await this.prisma.client.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return {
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

  private jsonValue(value: unknown): Prisma.InputJsonValue | undefined {
    if (value === undefined) {
      return undefined;
    }
    return sanitize(value) as Prisma.InputJsonValue;
  }
}
