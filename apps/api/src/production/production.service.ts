import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  FINISHED_MOVEMENT_IN_QUALITY,
  JOB_STATUS_FINISHED,
  JOB_STATUS_PENDING,
  MOVEMENT_CONSUMPTION,
  ORDER_STATUS_OPEN,
  PRODUCTION_ORDER_STATUS_CLOSED,
  PRODUCTION_ORDER_STATUS_OPEN,
  allocateFifo,
  canCloseProductionOrder,
  canReprintFrom,
  canTransitionJob,
  planQualityReceipt,
  jobStatusesForBucket,
  nextJobStatus,
  type FifoResult,
  type JobBucket,
  type JobStatus,
  type QualityResult,
} from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import { nextDocumentFolio } from "../commerce/document-folio";
import { rethrowCosting } from "../costs/costing-error";
import { CostsService } from "../costs/costs.service";
import { apiError } from "../http/api-error";
import type {
  ActualHoursInput,
  AssignPrinterInput,
  CreateProductionOrderInput,
  FinishJobInput,
  JobNoteInput,
  QualityCheckInput,
  StartJobInput,
} from "../http/production-validation";
import { fixed, toFifoLot } from "../inventory/inventory-views";
import { lockMaterialRows, runStockTransaction, stockMaterialIds, transactionOptions } from "../inventory/material-lock";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";
import {
  presentJob,
  presentProductionOrder,
  presentQuality,
  type EligibleOrderView,
  type ProductionJobView,
  type ProductionOrderView,
  type QualityCheckView,
} from "./production-views";

const jobInclude = {
  events: { orderBy: { occurredAt: "asc" as const } },
  consumptions: true,
  qualityCheck: true,
  orderItem: true,
  printer: true,
} as const;

const orderInclude = {
  order: { include: { customer: true } },
  jobs: { include: jobInclude, orderBy: { createdAt: "asc" as const } },
} as const;

@Injectable()
export class ProductionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly costs: CostsService,
  ) {}

  async listEligibleOrders(): Promise<{ orders: EligibleOrderView[] }> {
    const orders = await this.prisma.client.order.findMany({
      where: { status: ORDER_STATUS_OPEN, productionOrder: null },
      include: { customer: true, items: { orderBy: { sortOrder: "asc" } } },
      orderBy: { createdAt: "desc" },
    });
    return {
      orders: orders.map((order) => ({
        id: order.id,
        folio: order.folio,
        customerName: order.customer.name,
        createdAt: order.createdAt.toISOString(),
        items: order.items.map((item) => ({
          id: item.id,
          description: item.descriptionSnapshot,
          skuSnapshot: item.skuSnapshot,
          quantity: fixed(item.quantity, 4),
        })),
      })),
    };
  }

  async listOrders(limit: number, offset: number): Promise<{ orders: ProductionOrderView[] }> {
    const orders = await this.prisma.client.productionOrder.findMany({
      include: orderInclude,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    });
    return { orders: orders.map((order) => presentProductionOrder(order)) };
  }

  async getOrder(id: string): Promise<ProductionOrderView> {
    const order = await this.prisma.client.productionOrder.findUnique({
      where: { id },
      include: orderInclude,
    });
    if (!order) throw apiError("not_found", "not_found", "Production order does not exist.");
    return presentProductionOrder(order);
  }

  async createOrder(actor: AuthenticatedUser, input: CreateProductionOrderInput): Promise<ProductionOrderView> {
    return this.prisma.client.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "orders" WHERE "id" = CAST(${input.orderId} AS uuid) FOR UPDATE
      `;
      if (locked.length === 0) throw apiError("not_found", "not_found", "Order does not exist.");
      const order = await tx.order.findUniqueOrThrow({
        where: { id: input.orderId },
        include: { items: true, productionOrder: true },
      });
      if (order.status !== ORDER_STATUS_OPEN) {
        throw apiError("conflict", "order_not_open", "Only open orders can enter production.");
      }
      if (order.productionOrder) {
        throw apiError("conflict", "production_order_exists", "This order already has a production order.");
      }
      if (order.items.length === 0) {
        throw apiError("bad_request", "validation", "Order has no items.");
      }
      const folio = await nextDocumentFolio(tx, "production_orders");
      const created = await tx.productionOrder.create({
        data: {
          folio,
          orderId: order.id,
          status: PRODUCTION_ORDER_STATUS_OPEN,
          jobs: {
            create: order.items.map((item) => ({
              orderItemId: item.id,
              status: JOB_STATUS_PENDING,
            })),
          },
        },
      });
      const withJobs = await tx.productionOrder.findUniqueOrThrow({
        where: { id: created.id },
        include: orderInclude,
      });
      for (const job of withJobs.jobs) {
        await this.recordEvent(tx, {
          jobId: job.id,
          previousStatus: null,
          newStatus: JOB_STATUS_PENDING,
          userId: actor.id,
          notes: "Job created with production order.",
        });
      }
      await this.audit.record(tx, {
        userId: actor.id,
        action: "production_order.created",
        entityType: "production_order",
        entityId: created.id,
        newData: { folio, orderId: order.id, jobCount: order.items.length },
      });
      return presentProductionOrder(
        await tx.productionOrder.findUniqueOrThrow({ where: { id: created.id }, include: orderInclude }),
      );
    });
  }

  async listJobs(bucket: JobBucket, limit: number, offset: number): Promise<{ jobs: ProductionJobView[] }> {
    const jobs = await this.prisma.client.productionJob.findMany({
      where: { status: { in: [...jobStatusesForBucket(bucket)] } },
      include: jobInclude,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    });
    return { jobs: jobs.map((job) => presentJob(job)) };
  }

  async assignPrinter(
    actor: AuthenticatedUser,
    jobId: string,
    input: AssignPrinterInput,
  ): Promise<ProductionJobView> {
    return this.prisma.client.$transaction(async (tx) => {
      const job = await this.lockJob(tx, jobId);
      this.assertTransition(job.status as JobStatus, "assign");
      const printer = await tx.printer.findUnique({ where: { id: input.printerId } });
      if (!printer) throw apiError("not_found", "not_found", "Printer does not exist.");
      if (!printer.isActive) throw apiError("conflict", "printer_inactive", "Printer is inactive.");
      const next = nextJobStatus(job.status as JobStatus, "assign");
      const updated = await tx.productionJob.update({
        where: { id: job.id },
        data: { printerId: printer.id, status: next },
      });
      await this.recordEvent(tx, {
        jobId: job.id,
        previousStatus: job.status,
        newStatus: next,
        userId: actor.id,
        notes: `Assigned printer ${printer.name}.`,
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: "production_job.assigned",
        entityType: "production_job",
        entityId: job.id,
        previousData: { status: job.status, printerId: job.printerId },
        newData: { status: next, printerId: printer.id },
      });
      return presentJob(await this.loadJob(tx, updated.id));
    });
  }

  async start(actor: AuthenticatedUser, jobId: string, input: StartJobInput): Promise<ProductionJobView> {
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
        const job = await this.lockJob(tx, jobId);
        this.assertTransition(job.status as JobStatus, "start");
        if (!job.printerId) throw apiError("conflict", "printer_required", "Assign a printer before starting.");
        const materialIds = [...new Set(input.materials.map((item) => item.materialId))];
        const lockIds = new Set<string>();
        for (const materialId of materialIds) {
          for (const id of await stockMaterialIds(tx, materialId)) lockIds.add(id);
        }
        await lockMaterialRows(tx, [...lockIds]);
        const now = new Date();
        const next = nextJobStatus(job.status as JobStatus, "start");
        for (const materialInput of input.materials) {
          const material = await tx.material.findUnique({ where: { id: materialInput.materialId } });
          if (!material) throw apiError("not_found", "not_found", "Material does not exist.");
          if (!material.isActive) throw apiError("conflict", "material_inactive", "Material is inactive.");
          const lots = await tx.materialLot.findMany({ where: { materialId: material.id } });
          let allocation: FifoResult;
          try {
            allocation = allocateFifo(lots.map(toFifoLot), materialInput.quantityG);
          } catch (error) {
            rethrowCosting(error);
          }
          for (const update of allocation.updates) {
            await tx.materialLot.update({
              where: { id: update.id },
              data: { remainingWeightG: update.remainingGrams },
            });
          }
          for (const portion of allocation.allocations) {
            await tx.inventoryMovement.create({
              data: {
                materialId: material.id,
                materialLotId: portion.lotId,
                movementType: MOVEMENT_CONSUMPTION,
                quantityG: portion.grams,
                referenceType: "production_job",
                referenceId: job.id,
                userId: actor.id,
                notes: input.notes,
              },
            });
            await tx.materialConsumption.create({
              data: {
                productionJobId: job.id,
                materialLotId: portion.lotId,
                quantityG: portion.grams,
                unitCostSnapshot: new Prisma.Decimal(portion.unitCostPerGram).toFixed(4),
                totalCostSnapshot: new Prisma.Decimal(portion.cost).toFixed(2),
              },
            });
          }
          await this.costs.recalculate(tx, { materialId: material.id });
        }
        await tx.productionJob.update({
          where: { id: job.id },
          data: {
            status: next,
            estimatedHours: input.estimatedHours,
            startedAt: job.startedAt ?? now,
          },
        });
        await this.recordEvent(tx, {
          jobId: job.id,
          previousStatus: job.status,
          newStatus: next,
          userId: actor.id,
          notes: input.notes,
          occurredAt: now,
        });
        await this.audit.record(tx, {
          userId: actor.id,
          action: "production_job.started",
          entityType: "production_job",
          entityId: job.id,
          newData: { estimatedHours: input.estimatedHours, materials: input.materials },
        });
        return presentJob(await this.loadJob(tx, job.id), now);
      }, transactionOptions),
    );
  }

  async pause(actor: AuthenticatedUser, jobId: string, input: JobNoteInput): Promise<ProductionJobView> {
    return this.transition(actor, jobId, "pause", input.notes);
  }

  async resume(actor: AuthenticatedUser, jobId: string, input: JobNoteInput): Promise<ProductionJobView> {
    return this.transition(actor, jobId, "resume", input.notes);
  }

  async cancel(actor: AuthenticatedUser, jobId: string, input: JobNoteInput): Promise<ProductionJobView> {
    return this.transition(actor, jobId, "cancel", input.notes);
  }

  async fail(actor: AuthenticatedUser, jobId: string, input: JobNoteInput): Promise<ProductionJobView> {
    return this.prisma.client.$transaction(async (tx) => {
      const job = await this.lockJob(tx, jobId);
      this.assertTransition(job.status as JobStatus, "fail");
      const next = nextJobStatus(job.status as JobStatus, "fail");
      const now = new Date();
      await tx.productionJob.update({
        where: { id: job.id },
        data: { status: next, finishedAt: now },
      });
      await this.recordEvent(tx, {
        jobId: job.id,
        previousStatus: job.status,
        newStatus: next,
        userId: actor.id,
        notes: input.notes,
        occurredAt: now,
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: "production_job.failed",
        entityType: "production_job",
        entityId: job.id,
        newData: { notes: input.notes },
      });
      return presentJob(await this.loadJob(tx, job.id), now);
    });
  }

  async finish(actor: AuthenticatedUser, jobId: string, input: FinishJobInput): Promise<ProductionJobView> {
    return this.prisma.client.$transaction(async (tx) => {
      const job = await this.lockJob(tx, jobId);
      this.assertTransition(job.status as JobStatus, "finish");
      const next = nextJobStatus(job.status as JobStatus, "finish");
      const now = new Date();
      await tx.productionJob.update({
        where: { id: job.id },
        data: { status: next, finishedAt: now, actualHours: input.actualHours },
      });
      await this.recordEvent(tx, {
        jobId: job.id,
        previousStatus: job.status,
        newStatus: next,
        userId: actor.id,
        notes: input.notes,
        occurredAt: now,
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: "production_job.finished",
        entityType: "production_job",
        entityId: job.id,
        newData: { actualHours: input.actualHours },
      });
      return presentJob(await this.loadJob(tx, job.id), now);
    });
  }

  async updateActualHours(
    actor: AuthenticatedUser,
    jobId: string,
    input: ActualHoursInput,
  ): Promise<ProductionJobView> {
    return this.prisma.client.$transaction(async (tx) => {
      const job = await this.lockJob(tx, jobId);
      if (job.status !== JOB_STATUS_FINISHED) {
        throw apiError("conflict", "job_not_finished", "Actual hours can only be corrected on finished jobs.");
      }
      if (job.qualityCheck) {
        throw apiError("conflict", "quality_recorded", "Actual hours cannot change after quality is recorded.");
      }
      await tx.productionJob.update({
        where: { id: job.id },
        data: { actualHours: input.actualHours },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: "production_job.actual_hours_updated",
        entityType: "production_job",
        entityId: job.id,
        previousData: { actualHours: job.actualHours === null ? null : fixed(job.actualHours, 2) },
        newData: { actualHours: input.actualHours },
      });
      return presentJob(await this.loadJob(tx, job.id));
    });
  }

  async reprint(actor: AuthenticatedUser, jobId: string): Promise<ProductionJobView> {
    return this.prisma.client.$transaction(async (tx) => {
      const job = await this.lockJob(tx, jobId);
      const quality = job.qualityCheck?.result as QualityResult | null | undefined;
      if (!canReprintFrom(job.status as JobStatus, quality ?? null)) {
        throw apiError("conflict", "reprint_not_allowed", "Only failed or rejected jobs can be reprinted.");
      }
      const existing = await tx.productionJob.findUnique({ where: { replacesJobId: job.id } });
      if (existing) throw apiError("conflict", "reprint_exists", "A reprint job already exists.");
      const created = await tx.productionJob.create({
        data: {
          productionOrderId: job.productionOrderId,
          orderItemId: job.orderItemId,
          replacesJobId: job.id,
          status: JOB_STATUS_PENDING,
        },
      });
      await this.recordEvent(tx, {
        jobId: created.id,
        previousStatus: null,
        newStatus: JOB_STATUS_PENDING,
        userId: actor.id,
        notes: `Reprint of job ${job.id}.`,
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: "production_job.reprinted",
        entityType: "production_job",
        entityId: created.id,
        newData: { replacesJobId: job.id },
      });
      return presentJob(await this.loadJob(tx, created.id));
    });
  }

  async recordQuality(actor: AuthenticatedUser, input: QualityCheckInput): Promise<QualityCheckView> {
    return this.prisma.client.$transaction(async (tx) => {
      const job = await this.lockJob(tx, input.productionJobId);
      if (job.status !== JOB_STATUS_FINISHED) {
        throw apiError("conflict", "job_not_finished", "Quality requires a finished job.");
      }
      if (job.qualityCheck) {
        throw apiError("conflict", "quality_exists", "Quality was already recorded for this job.");
      }
      const now = new Date();
      const check = await tx.qualityCheck.create({
        data: {
          productionJobId: job.id,
          userId: actor.id,
          result: input.result,
          observations: input.observations,
          checkedAt: now,
        },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: "quality_check.created",
        entityType: "quality_check",
        entityId: check.id,
        newData: { productionJobId: job.id, result: input.result },
      });
      await this.receiveFinishedGoods(tx, actor.id, job.orderItemId, check.id, input.result);
      return presentQuality(check);
    });
  }

  async closeOrder(actor: AuthenticatedUser, orderId: string): Promise<ProductionOrderView> {
    return this.prisma.client.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "production_orders" WHERE "id" = CAST(${orderId} AS uuid) FOR UPDATE
      `;
      if (locked.length === 0) throw apiError("not_found", "not_found", "Production order does not exist.");
      const order = await tx.productionOrder.findUniqueOrThrow({
        where: { id: orderId },
        include: orderInclude,
      });
      if (order.status === PRODUCTION_ORDER_STATUS_CLOSED) {
        throw apiError("conflict", "already_closed", "Production order is already closed.");
      }
      const presented = presentProductionOrder(order);
      if (
        !canCloseProductionOrder(
          presented.lines.map((line) => ({
            orderItemId: line.orderItemId,
            jobs: line.jobs.map((job) => ({
              status: job.status as JobStatus,
              qualityResult: (job.qualityCheck?.result as QualityResult | undefined) ?? null,
            })),
          })),
        )
      ) {
        throw apiError(
          "conflict",
          "cannot_close",
          "Close requires every line to have an approved finished job and no open jobs.",
        );
      }
      const now = new Date();
      await tx.productionOrder.update({
        where: { id: order.id },
        data: { status: PRODUCTION_ORDER_STATUS_CLOSED, closedAt: now, closedBy: actor.id },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: "production_order.closed",
        entityType: "production_order",
        entityId: order.id,
        newData: { closedAt: now.toISOString() },
      });
      return presentProductionOrder(
        await tx.productionOrder.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude }),
        now,
      );
    });
  }

  private async transition(
    actor: AuthenticatedUser,
    jobId: string,
    transition: "pause" | "resume" | "cancel",
    notes: string | null,
  ): Promise<ProductionJobView> {
    return this.prisma.client.$transaction(async (tx) => {
      const job = await this.lockJob(tx, jobId);
      this.assertTransition(job.status as JobStatus, transition);
      const next = nextJobStatus(job.status as JobStatus, transition);
      const now = new Date();
      await tx.productionJob.update({ where: { id: job.id }, data: { status: next } });
      await this.recordEvent(tx, {
        jobId: job.id,
        previousStatus: job.status,
        newStatus: next,
        userId: actor.id,
        notes,
        occurredAt: now,
      });
      const action =
        transition === "pause"
          ? "production_job.paused"
          : transition === "resume"
            ? "production_job.resumed"
            : "production_job.cancelled";
      await this.audit.record(tx, {
        userId: actor.id,
        action,
        entityType: "production_job",
        entityId: job.id,
        previousData: { status: job.status },
        newData: { status: next },
      });
      return presentJob(await this.loadJob(tx, job.id), now);
    });
  }

  private assertTransition(status: JobStatus, transition: Parameters<typeof canTransitionJob>[1]): void {
    if (!canTransitionJob(status, transition)) {
      throw apiError("conflict", "invalid_transition", `Cannot ${transition} a job in status ${status}.`);
    }
  }

  private async receiveFinishedGoods(
    tx: Prisma.TransactionClient,
    userId: string,
    orderItemId: string,
    qualityCheckId: string,
    result: QualityResult,
  ): Promise<void> {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "order_items" WHERE "id" = CAST(${orderItemId} AS uuid) FOR UPDATE
    `;
    if (locked.length === 0) throw apiError("not_found", "not_found", "Order item does not exist.");
    const existing = await tx.finishedInventoryMovement.findFirst({
      where: { orderItemId, movementType: FINISHED_MOVEMENT_IN_QUALITY },
      select: { id: true },
    });
    const item = await tx.orderItem.findUniqueOrThrow({ where: { id: orderItemId } });
    const planned = planQualityReceipt({
      approved: result === "APPROVED",
      alreadyReceived: existing !== null,
      orderItemId,
      productId: item.productId,
      variantId: item.variantId,
      quantity: item.quantity.toFixed(4),
    });
    if (!planned?.orderItemId) return;
    const movement = await tx.finishedInventoryMovement.create({
      data: {
        productId: planned.productId,
        variantId: planned.variantId,
        orderItemId: planned.orderItemId,
        movementType: planned.movementType,
        quantity: planned.quantity,
        qualityCheckId,
        userId,
      },
    });
    await this.audit.record(tx, {
      userId,
      action: "finished_inventory.received",
      entityType: "finished_inventory_movement",
      entityId: movement.id,
      newData: {
        orderItemId,
        productId: planned.productId,
        variantId: planned.variantId,
        quantity: planned.quantity,
      },
    });
  }

  private async lockJob(tx: Prisma.TransactionClient, jobId: string) {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "production_jobs" WHERE "id" = CAST(${jobId} AS uuid) FOR UPDATE
    `;
    if (locked.length === 0) throw apiError("not_found", "not_found", "Production job does not exist.");
    return tx.productionJob.findUniqueOrThrow({
      where: { id: jobId },
      include: { qualityCheck: true },
    });
  }

  private async loadJob(tx: Prisma.TransactionClient, jobId: string) {
    return tx.productionJob.findUniqueOrThrow({ where: { id: jobId }, include: jobInclude });
  }

  private async recordEvent(
    tx: Prisma.TransactionClient,
    input: {
      jobId: string;
      previousStatus: string | null;
      newStatus: string;
      userId: string;
      notes?: string | null;
      occurredAt?: Date;
    },
  ) {
    await tx.productionJobEvent.create({
      data: {
        productionJobId: input.jobId,
        previousStatus: input.previousStatus,
        newStatus: input.newStatus,
        userId: input.userId,
        occurredAt: input.occurredAt ?? new Date(),
        notes: input.notes ?? null,
      },
    });
  }
}
