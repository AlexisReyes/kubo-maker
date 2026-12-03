import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { apiError } from "../http/api-error";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";
import { presentCategory, type PublicCategory } from "./catalog-views";

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(includeInactive: boolean): Promise<{ categories: PublicCategory[] }> {
    const categories = await this.prisma.client.category.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: { name: "asc" },
    });
    return { categories: categories.map(presentCategory) };
  }

  async create(
    actor: AuthenticatedUser,
    input: { name: string; description: string | null },
  ): Promise<PublicCategory> {
    await this.assertUniqueName(input.name);
    return this.prisma.client.$transaction(async (tx) => {
      const category = await tx.category.create({
        data: {
          name: input.name,
          description: input.description,
        },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: "category.created",
        entityType: "category",
        entityId: category.id,
        newData: presentCategory(category),
      });
      return presentCategory(category);
    });
  }

  async update(
    actor: AuthenticatedUser,
    categoryId: string,
    changes: { name?: string; description?: string | null },
  ): Promise<PublicCategory> {
    if (changes.name) {
      await this.assertUniqueName(changes.name, categoryId);
    }
    return this.prisma.client.$transaction(async (tx) => {
      const existing = await tx.category.findUnique({ where: { id: categoryId } });
      if (!existing) {
        throw apiError("not_found", "not_found", "Category does not exist.");
      }
      const category = await tx.category.update({
        where: { id: categoryId },
        data: {
          name: changes.name,
          description: changes.description,
        },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: "category.updated",
        entityType: "category",
        entityId: category.id,
        previousData: presentCategory(existing),
        newData: presentCategory(category),
      });
      return presentCategory(category);
    });
  }

  async setActive(actor: AuthenticatedUser, categoryId: string, isActive: boolean): Promise<PublicCategory> {
    return this.prisma.client.$transaction(async (tx) => {
      const existing = await tx.category.findUnique({ where: { id: categoryId } });
      if (!existing) {
        throw apiError("not_found", "not_found", "Category does not exist.");
      }
      const category = await tx.category.update({
        where: { id: categoryId },
        data: { isActive },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: isActive ? "category.activated" : "category.deactivated",
        entityType: "category",
        entityId: category.id,
        previousData: presentCategory(existing),
        newData: presentCategory(category),
      });
      return presentCategory(category);
    });
  }

  private async assertUniqueName(name: string, excludeId?: string): Promise<void> {
    const rows = excludeId
      ? await this.prisma.client.$queryRaw<Array<{ id: string }>>(
          Prisma.sql`SELECT id FROM categories WHERE lower(name) = lower(${name}) AND id <> ${excludeId}::uuid LIMIT 1`,
        )
      : await this.prisma.client.$queryRaw<Array<{ id: string }>>(
          Prisma.sql`SELECT id FROM categories WHERE lower(name) = lower(${name}) LIMIT 1`,
        );
    if (rows.length > 0) {
      throw apiError("conflict", "conflict", "Category name already exists.");
    }
  }
}
