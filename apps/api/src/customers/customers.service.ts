import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { apiError } from "../http/api-error";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";

export type PublicCustomer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

function presentCustomer(customer: {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): PublicCustomer {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    notes: customer.notes,
    isActive: customer.isActive,
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
  };
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(input: {
    q?: string;
    includeInactive: boolean;
    limit: number;
    offset: number;
  }): Promise<{ customers: PublicCustomer[]; total: number }> {
    const term = input.q?.trim();
    const where: Prisma.CustomerWhereInput = {
      ...(input.includeInactive ? {} : { isActive: true }),
      ...(term
        ? {
            OR: [
              { name: { contains: term, mode: "insensitive" } },
              { phone: { contains: term, mode: "insensitive" } },
              { email: { contains: term, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [total, customers] = await this.prisma.client.$transaction([
      this.prisma.client.customer.count({ where }),
      this.prisma.client.customer.findMany({
        where,
        orderBy: { name: "asc" },
        take: input.limit,
        skip: input.offset,
      }),
    ]);
    return { total, customers: customers.map(presentCustomer) };
  }

  async get(customerId: string): Promise<PublicCustomer> {
    const customer = await this.prisma.client.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      throw apiError("not_found", "not_found", "Customer does not exist.");
    }
    return presentCustomer(customer);
  }

  async history(customerId: string): Promise<{
    quotes: Array<{ id: string; folio: string; status: string; total: string; createdAt: string }>;
    orders: Array<{ id: string; folio: string; status: string; total: string; createdAt: string }>;
  }> {
    await this.get(customerId);
    const [quotes, orders] = await Promise.all([
      this.prisma.client.quote.findMany({
        where: { customerId },
        orderBy: { createdAt: "desc" },
        select: { id: true, folio: true, status: true, total: true, createdAt: true },
      }),
      this.prisma.client.order.findMany({
        where: { customerId },
        orderBy: { createdAt: "desc" },
        select: { id: true, folio: true, status: true, total: true, createdAt: true },
      }),
    ]);
    return {
      quotes: quotes.map((quote) => ({
        id: quote.id,
        folio: quote.folio,
        status: quote.status,
        total: quote.total.toFixed(2),
        createdAt: quote.createdAt.toISOString(),
      })),
      orders: orders.map((order) => ({
        id: order.id,
        folio: order.folio,
        status: order.status,
        total: order.total.toFixed(2),
        createdAt: order.createdAt.toISOString(),
      })),
    };
  }

  async create(
    actor: AuthenticatedUser,
    input: { name: string; phone: string | null; email: string | null; notes: string | null },
  ): Promise<PublicCustomer> {
    return this.prisma.client.$transaction(async (tx) => {
      const customer = await tx.customer.create({ data: input });
      const presented = presentCustomer(customer);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "customer.created",
        entityType: "customer",
        entityId: customer.id,
        newData: presented,
      });
      return presented;
    });
  }

  async update(
    actor: AuthenticatedUser,
    customerId: string,
    changes: {
      name?: string;
      phone?: string | null;
      email?: string | null;
      notes?: string | null;
    },
  ): Promise<PublicCustomer> {
    return this.prisma.client.$transaction(async (tx) => {
      const existing = await tx.customer.findUnique({ where: { id: customerId } });
      if (!existing) {
        throw apiError("not_found", "not_found", "Customer does not exist.");
      }
      const customer = await tx.customer.update({
        where: { id: customerId },
        data: changes,
      });
      const presented = presentCustomer(customer);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "customer.updated",
        entityType: "customer",
        entityId: customer.id,
        previousData: presentCustomer(existing),
        newData: presented,
      });
      return presented;
    });
  }

  async setActive(
    actor: AuthenticatedUser,
    customerId: string,
    isActive: boolean,
  ): Promise<PublicCustomer> {
    return this.prisma.client.$transaction(async (tx) => {
      const existing = await tx.customer.findUnique({ where: { id: customerId } });
      if (!existing) {
        throw apiError("not_found", "not_found", "Customer does not exist.");
      }
      const customer = await tx.customer.update({
        where: { id: customerId },
        data: { isActive },
      });
      const presented = presentCustomer(customer);
      await this.audit.record(tx, {
        userId: actor.id,
        action: isActive ? "customer.activated" : "customer.deactivated",
        entityType: "customer",
        entityId: customer.id,
        previousData: presentCustomer(existing),
        newData: presented,
      });
      return presented;
    });
  }
}
