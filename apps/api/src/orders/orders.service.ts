import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { apiError } from "../http/api-error";
import { PrismaService } from "../prisma/prisma.service";
import { presentOrder, type OrderView } from "./order-views";

const orderInclude = {
  items: true,
  payments: true,
  customer: true,
  quote: true,
} as const;

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(input: {
    customerId?: string;
    status?: string;
    limit: number;
    offset: number;
  }): Promise<{ total: number; orders: OrderView[] }> {
    const where: Prisma.OrderWhereInput = {};
    if (input.customerId) where.customerId = input.customerId;
    if (input.status) where.status = input.status;
    const [total, orders] = await Promise.all([
      this.prisma.client.order.count({ where }),
      this.prisma.client.order.findMany({
        where,
        include: orderInclude,
        orderBy: { createdAt: "desc" },
        take: input.limit,
        skip: input.offset,
      }),
    ]);
    return { total, orders: orders.map(presentOrder) };
  }

  async get(orderId: string): Promise<OrderView> {
    const order = await this.prisma.client.order.findUnique({
      where: { id: orderId },
      include: orderInclude,
    });
    if (!order) throw apiError("not_found", "not_found", "Order does not exist.");
    return presentOrder(order);
  }
}
