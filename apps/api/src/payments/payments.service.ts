import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { CostingError, calculateOrderBalance } from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import { apiError } from "../http/api-error";
import { fixed } from "../inventory/inventory-views";
import { presentOrder, presentPayment, type OrderView, type PaymentView } from "../orders/order-views";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";

const orderInclude = {
  items: true,
  payments: true,
  customer: true,
  quote: true,
} as const;

export type PaymentRecordInput = {
  orderId: string;
  paymentMethod: string;
  amount: string;
  paidAt: string;
  reference: string | null;
  notes: string | null;
};

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(
    actor: AuthenticatedUser,
    input: PaymentRecordInput,
  ): Promise<{ payment: PaymentView; order: OrderView }> {
    return this.prisma.client.$transaction((tx) => this.record(tx, actor, input));
  }

  async record(
    tx: Prisma.TransactionClient,
    actor: AuthenticatedUser,
    input: PaymentRecordInput,
  ): Promise<{ payment: PaymentView; order: OrderView }> {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "orders" WHERE "id" = CAST(${input.orderId} AS uuid) FOR UPDATE
    `;
    if (locked.length === 0) throw apiError("not_found", "not_found", "Order does not exist.");
    const order = await tx.order.findUniqueOrThrow({
      where: { id: input.orderId },
      include: orderInclude,
    });
    try {
      calculateOrderBalance(fixed(order.total, 2), [
        ...order.payments.map((payment) => fixed(payment.amount, 2)),
        input.amount,
      ]);
    } catch (error) {
      if (error instanceof CostingError) {
        throw apiError("bad_request", error.code, error.message);
      }
      throw error;
    }
    const payment = await tx.payment.create({
      data: {
        orderId: order.id,
        userId: actor.id,
        paymentMethod: input.paymentMethod,
        amount: new Prisma.Decimal(input.amount),
        paidAt: new Date(input.paidAt),
        reference: input.reference,
        notes: input.notes,
      },
    });
    const refreshed = await tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: orderInclude,
    });
    const paymentView = presentPayment(payment);
    const orderView = presentOrder(refreshed);
    await this.audit.record(tx, {
      userId: actor.id,
      action: "payment.created",
      entityType: "payment",
      entityId: payment.id,
      newData: {
        orderId: order.id,
        amount: paymentView.amount,
        paymentMethod: paymentView.paymentMethod,
        balance: orderView.balance,
      },
    });
    return { payment: paymentView, order: orderView };
  }
}
