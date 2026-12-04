import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  DELIVERY_STATUS_DELIVERED,
  FINISHED_MOVEMENT_OUT_DELIVERY,
  ORDER_STATUS_OPEN,
  lineIsDeliverable,
  planDelivery,
  stockPositions,
  type PlannedDelivery,
  type JobStatus,
  type QualityResult,
  type StockPosition,
} from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import { apiError } from "../http/api-error";
import type { CreateDeliveryInput } from "../http/fulfillment-validation";
import { runStockTransaction, transactionOptions } from "../inventory/material-lock";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";
import { rethrowFinished } from "./finished-goods-error";
import { quantity, toFinishedMovement } from "./fulfillment-views";
import { lockFinishedRows } from "./stock-lock";

const orderGraph = {
  customer: true,
  items: { orderBy: { sortOrder: "asc" as const } },
  productionOrder: { include: { jobs: { include: { qualityCheck: true } } } },
  deliveries: { include: { items: true } },
} satisfies Prisma.OrderInclude;

type OrderGraph = Prisma.OrderGetPayload<{ include: typeof orderGraph }>;

export type DeliveryItemView = {
  id: string;
  orderItemId: string;
  description: string;
  sku: string | null;
  quantity: string;
};

export type DeliveryView = {
  id: string;
  orderId: string;
  orderFolio: string;
  customerName: string;
  deliveryType: string;
  status: string;
  responsibleUserId: string;
  deliveredAt: string;
  notes: string | null;
  createdAt: string;
  items: DeliveryItemView[];
};

export type ReadyLineView = {
  orderItemId: string;
  description: string;
  sku: string | null;
  ordered: string;
  delivered: string;
  shippable: string;
};

export type ReadyOrderView = {
  id: string;
  folio: string;
  customerName: string;
  lines: ReadyLineView[];
};

const deliveryInclude = {
  order: { include: { customer: true } },
  items: { include: { orderItem: true }, orderBy: { id: "asc" as const } },
} satisfies Prisma.DeliveryInclude;

type DeliveryGraph = Prisma.DeliveryGetPayload<{ include: typeof deliveryInclude }>;

@Injectable()
export class DeliveriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(limit: number): Promise<{ deliveries: DeliveryView[] }> {
    const rows = await this.prisma.client.delivery.findMany({
      include: deliveryInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    });
    return { deliveries: rows.map(presentDelivery) };
  }

  async get(id: string): Promise<DeliveryView> {
    const row = await this.prisma.client.delivery.findUnique({ where: { id }, include: deliveryInclude });
    if (!row) throw apiError("not_found", "not_found", "Delivery does not exist.");
    return presentDelivery(row);
  }

  async ready(limit: number): Promise<{ orders: ReadyOrderView[] }> {
    const orders = await this.prisma.client.order.findMany({
      where: { status: ORDER_STATUS_OPEN },
      include: orderGraph,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    });
    const positions = stockPositions((await this.movementsFor(this.prisma.client, orders)).map(toFinishedMovement));
    const ready = orders
      .map((order) => presentReady(order, positions))
      .filter((order) => order.lines.length > 0);
    return { orders: ready };
  }

  async create(actor: AuthenticatedUser, input: CreateDeliveryInput): Promise<DeliveryView> {
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "orders" WHERE "id" = CAST(${input.orderId} AS uuid) FOR UPDATE
        `;
        if (locked.length === 0) throw apiError("not_found", "not_found", "Order does not exist.");
        const order = await tx.order.findUniqueOrThrow({ where: { id: input.orderId }, include: orderGraph });
        if (order.status !== ORDER_STATUS_OPEN) {
          throw apiError("conflict", "order_closed", "Only an open order can be delivered.");
        }
        const itemsById = new Map(order.items.map((item) => [item.id, item]));
        for (const requested of input.items) {
          if (!itemsById.has(requested.orderItemId)) {
            throw apiError("bad_request", "validation", "Delivery item is not part of this order.");
          }
        }
        const productIds = order.items.flatMap((item) => (item.productId ? [item.productId] : []));
        await lockFinishedRows(
          tx,
          productIds,
          order.items.map((item) => item.id),
        );
        const movements = await this.movementsFor(tx, [order]);
        const planned = planShipment(order, input, itemsById, movements);

        const now = new Date();
        const delivery = await tx.delivery.create({
          data: {
            orderId: order.id,
            deliveryType: input.deliveryType,
            status: DELIVERY_STATUS_DELIVERED,
            responsibleUserId: actor.id,
            deliveredAt: now,
            notes: input.notes,
          },
        });
        const itemIds = new Map<string, string>();
        for (const item of planned.items) {
          const created = await tx.deliveryItem.create({
            data: {
              deliveryId: delivery.id,
              orderItemId: item.orderItemId,
              quantity: item.quantity,
            },
          });
          itemIds.set(item.orderItemId, created.id);
        }
        for (const issue of planned.issues) {
          const deliveryItemId = itemIds.get(issue.orderItemId);
          if (!deliveryItemId) {
            throw apiError("conflict", "finished_unavailable", "Finished stock is not enough for this delivery.");
          }
          await tx.finishedInventoryMovement.create({
            data: {
              productId: issue.productId,
              variantId: issue.variantId,
              orderItemId: issue.reservationOrderItemId,
              movementType: FINISHED_MOVEMENT_OUT_DELIVERY,
              quantity: issue.quantity,
              deliveryItemId,
              userId: actor.id,
            },
          });
        }
        await this.audit.record(tx, {
          userId: actor.id,
          action: "delivery.created",
          entityType: "delivery",
          entityId: delivery.id,
          newData: {
            orderId: order.id,
            deliveryType: input.deliveryType,
            items: planned.items,
          },
        });
        return presentDelivery(
          await tx.delivery.findUniqueOrThrow({ where: { id: delivery.id }, include: deliveryInclude }),
        );
      }, transactionOptions),
    );
  }

  private async movementsFor(tx: Prisma.TransactionClient | PrismaService["client"], orders: OrderGraph[]) {
    const lineIds = orders.flatMap((order) => order.items.map((item) => item.id));
    const productIds = [
      ...new Set(orders.flatMap((order) => order.items.flatMap((item) => (item.productId ? [item.productId] : [])))),
    ];
    if (lineIds.length === 0) return [];
    return tx.finishedInventoryMovement.findMany({
      where: {
        OR: [
          { orderItemId: { in: lineIds } },
          ...(productIds.length > 0 ? [{ productId: { in: productIds }, orderItemId: null }] : []),
        ],
      },
    });
  }
}

function planShipment(
  order: OrderGraph,
  input: CreateDeliveryInput,
  itemsById: Map<string, OrderGraph["items"][number]>,
  movements: Array<{
    productId: string | null;
    variantId: string | null;
    orderItemId: string | null;
    movementType: string;
    quantity: Prisma.Decimal;
  }>,
): PlannedDelivery {
  const delivered = deliveredByLine(order);
  const jobs = jobsByLine(order);
  try {
    return planDelivery(
      input.items.map((requested) => {
        const item = itemsById.get(requested.orderItemId);
        if (!item) throw apiError("bad_request", "validation", "Delivery item is not part of this order.");
        return {
          orderItemId: item.id,
          productId: item.productId,
          variantId: item.variantId,
          orderedQuantity: quantity(item.quantity),
          deliveredQuantity: quantity(delivered.get(item.id) ?? 0),
          requestedQuantity: requested.quantity,
          deliverable: lineIsDeliverable(jobs.get(item.id) ?? []),
        };
      }),
      movements.map(toFinishedMovement),
    );
  } catch (error) {
    rethrowFinished(error);
  }
}

function jobsByLine(order: OrderGraph): Map<string, Array<{ status: JobStatus; qualityResult: QualityResult | null }>> {
  const jobs = new Map<string, Array<{ status: JobStatus; qualityResult: QualityResult | null }>>();
  for (const job of order.productionOrder?.jobs ?? []) {
    const current = jobs.get(job.orderItemId) ?? [];
    current.push({
      status: job.status as JobStatus,
      qualityResult: (job.qualityCheck?.result as QualityResult | undefined) ?? null,
    });
    jobs.set(job.orderItemId, current);
  }
  return jobs;
}

function deliveredByLine(order: OrderGraph): Map<string, Prisma.Decimal> {
  const delivered = new Map<string, Prisma.Decimal>();
  for (const delivery of order.deliveries) {
    for (const item of delivery.items) {
      const current = delivered.get(item.orderItemId) ?? new Prisma.Decimal(0);
      delivered.set(item.orderItemId, current.add(item.quantity));
    }
  }
  return delivered;
}

function onHand(
  positions: StockPosition[],
  productId: string | null,
  variantId: string | null,
  orderItemId: string | null,
): Prisma.Decimal {
  const found = positions.find(
    (position) =>
      position.productId === productId && position.variantId === variantId && position.orderItemId === orderItemId,
  );
  return new Prisma.Decimal(found?.onHand ?? 0);
}

function presentReady(order: OrderGraph, positions: StockPosition[]): ReadyOrderView {
  const delivered = deliveredByLine(order);
  const jobs = jobsByLine(order);
  const lines: ReadyLineView[] = [];
  for (const item of order.items) {
    const already = delivered.get(item.id) ?? new Prisma.Decimal(0);
    const remaining = new Prisma.Decimal(item.quantity).sub(already);
    if (remaining.lessThanOrEqualTo(0) || !lineIsDeliverable(jobs.get(item.id) ?? [])) continue;
    const reserved = onHand(positions, item.productId, item.variantId, item.id);
    const free = item.productId ? onHand(positions, item.productId, item.variantId, null) : new Prisma.Decimal(0);
    const available = reserved.add(free);
    const shippable = remaining.lessThan(available) ? remaining : available;
    if (shippable.lessThanOrEqualTo(0)) continue;
    lines.push({
      orderItemId: item.id,
      description: item.descriptionSnapshot,
      sku: item.skuSnapshot,
      ordered: quantity(item.quantity),
      delivered: quantity(already),
      shippable: quantity(shippable),
    });
  }
  return {
    id: order.id,
    folio: order.folio,
    customerName: order.customer.name,
    lines,
  };
}

function presentDelivery(row: DeliveryGraph): DeliveryView {
  return {
    id: row.id,
    orderId: row.orderId,
    orderFolio: row.order.folio,
    customerName: row.order.customer.name,
    deliveryType: row.deliveryType,
    status: row.status,
    responsibleUserId: row.responsibleUserId,
    deliveredAt: row.deliveredAt.toISOString(),
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    items: row.items.map((item) => ({
      id: item.id,
      orderItemId: item.orderItemId,
      description: item.orderItem.descriptionSnapshot,
      sku: item.orderItem.skuSnapshot,
      quantity: quantity(item.quantity),
    })),
  };
}
