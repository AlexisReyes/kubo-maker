import type {
  MaterialConsumption,
  ProductionJob,
  ProductionJobEvent,
  ProductionOrder,
  QualityCheck,
} from "@prisma/client";
import { Prisma } from "@prisma/client";
import {
  calculateJobTimes,
  canCloseProductionOrder,
  lineReadyForDelivery,
  type JobStatus,
  type QualityResult,
} from "@kubo-maker/shared";
import { fixed } from "../inventory/inventory-views";

export type ProductionJobEventView = {
  id: string;
  previousStatus: string | null;
  newStatus: string;
  userId: string;
  occurredAt: string;
  notes: string | null;
};

export type MaterialConsumptionView = {
  id: string;
  materialLotId: string;
  quantityG: string;
  unitCostSnapshot: string;
  totalCostSnapshot: string;
  createdAt: string;
};

export type QualityCheckView = {
  id: string;
  result: string;
  observations: string | null;
  userId: string;
  checkedAt: string;
};

export type ProductionJobView = {
  id: string;
  productionOrderId: string;
  orderItemId: string;
  printerId: string | null;
  replacesJobId: string | null;
  status: string;
  estimatedHours: string | null;
  actualHours: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  effectiveHours: string;
  elapsedHours: string;
  orderItemDescription?: string;
  orderItemSku?: string | null;
  orderItemQuantity?: string;
  printerName?: string | null;
  events: ProductionJobEventView[];
  consumptions: MaterialConsumptionView[];
  qualityCheck: QualityCheckView | null;
};

export type LineProgressView = {
  orderItemId: string;
  description: string;
  skuSnapshot: string | null;
  quantity: string;
  readyForDelivery: boolean;
  jobs: ProductionJobView[];
};

export type ProductionOrderView = {
  id: string;
  folio: string;
  orderId: string;
  orderFolio?: string;
  customerName?: string;
  status: string;
  createdAt: string;
  closedAt: string | null;
  closedBy: string | null;
  canClose: boolean;
  jobs: ProductionJobView[];
  lines: LineProgressView[];
};

export type EligibleOrderView = {
  id: string;
  folio: string;
  customerName: string;
  createdAt: string;
  items: Array<{
    id: string;
    description: string;
    skuSnapshot: string | null;
    quantity: string;
  }>;
};

type JobRecord = ProductionJob & {
  events?: ProductionJobEvent[];
  consumptions?: MaterialConsumption[];
  qualityCheck?: QualityCheck | null;
  orderItem?: { descriptionSnapshot: string; skuSnapshot: string | null; quantity: Prisma.Decimal };
  printer?: { name: string } | null;
};

type OrderRecord = ProductionOrder & {
  order?: { folio: string; customer?: { name: string } };
  jobs: JobRecord[];
};

export function presentEvent(event: ProductionJobEvent): ProductionJobEventView {
  return {
    id: event.id,
    previousStatus: event.previousStatus,
    newStatus: event.newStatus,
    userId: event.userId,
    occurredAt: event.occurredAt.toISOString(),
    notes: event.notes,
  };
}

export function presentConsumption(row: MaterialConsumption): MaterialConsumptionView {
  return {
    id: row.id,
    materialLotId: row.materialLotId,
    quantityG: fixed(row.quantityG, 4),
    unitCostSnapshot: fixed(row.unitCostSnapshot, 4),
    totalCostSnapshot: fixed(row.totalCostSnapshot, 2),
    createdAt: row.createdAt.toISOString(),
  };
}

export function presentQuality(check: QualityCheck): QualityCheckView {
  return {
    id: check.id,
    result: check.result,
    observations: check.observations,
    userId: check.userId,
    checkedAt: check.checkedAt.toISOString(),
  };
}

export function presentJob(job: JobRecord, now = new Date()): ProductionJobView {
  const events = (job.events ?? []).map(presentEvent);
  const times = calculateJobTimes(
    (job.events ?? []).map((event) => ({
      previousStatus: (event.previousStatus as JobStatus | null) ?? null,
      newStatus: event.newStatus as JobStatus,
      occurredAt: event.occurredAt.toISOString(),
    })),
    {
      now: now.toISOString(),
      finishedAt: job.finishedAt?.toISOString() ?? null,
    },
  );
  return {
    id: job.id,
    productionOrderId: job.productionOrderId,
    orderItemId: job.orderItemId,
    printerId: job.printerId,
    replacesJobId: job.replacesJobId,
    status: job.status,
    estimatedHours: job.estimatedHours === null ? null : fixed(job.estimatedHours, 2),
    actualHours: job.actualHours === null ? null : fixed(job.actualHours, 2),
    startedAt: job.startedAt?.toISOString() ?? null,
    finishedAt: job.finishedAt?.toISOString() ?? null,
    createdAt: job.createdAt.toISOString(),
    effectiveHours: times.effectiveHours,
    elapsedHours: times.elapsedHours,
    orderItemDescription: job.orderItem?.descriptionSnapshot,
    orderItemSku: job.orderItem?.skuSnapshot,
    orderItemQuantity: job.orderItem ? fixed(job.orderItem.quantity, 4) : undefined,
    printerName: job.printer?.name ?? null,
    events,
    consumptions: (job.consumptions ?? []).map(presentConsumption),
    qualityCheck: job.qualityCheck ? presentQuality(job.qualityCheck) : null,
  };
}

export function presentProductionOrder(order: OrderRecord, now = new Date()): ProductionOrderView {
  const jobs = order.jobs.map((job) => presentJob(job, now));
  const byLine = new Map<string, LineProgressView>();
  for (const job of order.jobs) {
    const item = job.orderItem;
    if (!item) continue;
    const existing = byLine.get(job.orderItemId);
    const jobView = presentJob(job, now);
    if (!existing) {
      byLine.set(job.orderItemId, {
        orderItemId: job.orderItemId,
        description: item.descriptionSnapshot,
        skuSnapshot: item.skuSnapshot,
        quantity: fixed(item.quantity, 4),
        readyForDelivery: false,
        jobs: [jobView],
      });
    } else {
      existing.jobs.push(jobView);
    }
  }
  const lines = [...byLine.values()].map((line) => ({
    ...line,
    readyForDelivery: lineReadyForDelivery(
      line.jobs.map((job) => ({
        status: job.status as JobStatus,
        qualityResult: (job.qualityCheck?.result as QualityResult | undefined) ?? null,
      })),
    ),
  }));
  return {
    id: order.id,
    folio: order.folio,
    orderId: order.orderId,
    orderFolio: order.order?.folio,
    customerName: order.order?.customer?.name,
    status: order.status,
    createdAt: order.createdAt.toISOString(),
    closedAt: order.closedAt?.toISOString() ?? null,
    closedBy: order.closedBy,
    canClose: canCloseProductionOrder(
      lines.map((line) => ({
        orderItemId: line.orderItemId,
        jobs: line.jobs.map((job) => ({
          status: job.status as JobStatus,
          qualityResult: (job.qualityCheck?.result as QualityResult | undefined) ?? null,
        })),
      })),
    ),
    jobs,
    lines,
  };
}
