import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  ORDER_STATUS_COMPLETED,
  PERMISSION_PAYMENTS_MANAGE,
  hasPermission,
} from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import { assertActiveCustomer, documentTotalsOrThrow, resolveDocumentLine } from "../commerce/document-lines";
import { nextDocumentFolio } from "../commerce/document-folio";
import { apiError } from "../http/api-error";
import type { DirectOrderBody } from "../http/commerce-validation";
import { PaymentsService } from "../payments/payments.service";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";
import { decimal } from "../quotes/quote-views";
import { presentOrder, type OrderView } from "./order-views";

const orderInclude = {
  items: true,
  payments: true,
  customer: true,
  quote: true,
} as const;

const NO_DISCOUNT = { type: null, value: null, reason: null } as const;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly payments: PaymentsService,
  ) {}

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

  async createDirect(actor: AuthenticatedUser, input: DirectOrderBody): Promise<OrderView> {
    if (input.payment && !hasPermission(actor.permissions, PERMISSION_PAYMENTS_MANAGE)) {
      throw apiError("forbidden", "forbidden", "Payment permission is required.");
    }
    return this.prisma.client.$transaction(async (tx) => {
      const customer = await assertActiveCustomer(tx, input.customerId);
      const prepared = [];
      const lineInputs = [];
      for (const item of input.items) {
        const resolved = await resolveDocumentLine(tx, item);
        prepared.push({
          productId: item.productId,
          variantId: item.variantId,
          descriptionSnapshot: resolved.description,
          skuSnapshot: resolved.skuSnapshot,
          quantity: decimal(item.quantity),
          unitPrice: decimal(item.unitPrice),
          isCustom: item.isCustom,
        });
        lineInputs.push({
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discount: NO_DISCOUNT,
        });
      }
      const totals = documentTotalsOrThrow(lineInputs, NO_DISCOUNT);
      const folio = await nextDocumentFolio(tx, "orders");
      const delivery = input.delivery;
      let deliveryName = customer.name;
      if (input.status !== ORDER_STATUS_COMPLETED) {
        if (!delivery) {
          throw apiError("bad_request", "validation", "A pending sale requires delivery data.");
        }
        deliveryName = delivery.deliveryName;
      }
      const order = await tx.order.create({
        data: {
          folio,
          customerId: customer.id,
          quoteId: null,
          status: input.status,
          subtotal: decimal(totals.subtotal),
          discountType: null,
          discountValue: null,
          discountAmount: decimal(totals.discountAmount),
          discountReason: null,
          total: decimal(totals.total),
          deliveryName,
          deliveryPhone: delivery?.deliveryPhone ?? null,
          deliveryAddress: delivery ? delivery.deliveryAddress : Prisma.DbNull,
          items: {
            create: prepared.map((row, index) => ({
              ...row,
              sortOrder: index,
              discountAmount: decimal(totals.lines[index].discountAmount),
              lineTotal: decimal(totals.lines[index].lineTotal),
            })),
          },
        },
        include: orderInclude,
      });
      if (input.payment) {
        await this.payments.record(tx, actor, { orderId: order.id, ...input.payment });
      }
      const refreshed = await tx.order.findUniqueOrThrow({
        where: { id: order.id },
        include: orderInclude,
      });
      const view = presentOrder(refreshed);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "order.direct_created",
        entityType: "order",
        entityId: order.id,
        newData: {
          orderFolio: view.folio,
          status: view.status,
          total: view.total,
          balance: view.balance,
        },
      });
      return view;
    });
  }
}
