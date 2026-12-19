import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  MOVEMENT_CONSUMPTION,
  allocateFifo,
  planManualReceipt,
  stockPositions,
  type FifoResult,
  type ManualReceiptPlan,
  type StockPosition,
} from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import { rethrowCosting } from "../costs/costing-error";
import { CostsService } from "../costs/costs.service";
import { apiError } from "../http/api-error";
import type { FinishedReceiptInput } from "../http/fulfillment-validation";
import { toFifoLot } from "../inventory/inventory-views";
import { lockMaterialRows, runStockTransaction, stockMaterialIds, transactionOptions } from "../inventory/material-lock";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";
import { rethrowFinished } from "./finished-goods-error";
import { quantity, toFinishedMovement } from "./fulfillment-views";
import { lockFinishedRows } from "./stock-lock";

export type FinishedPositionView = {
  productId: string | null;
  variantId: string | null;
  orderItemId: string | null;
  scope: "reserved" | "free";
  sku: string | null;
  name: string;
  onHand: string;
};

export type FinishedMovementView = {
  id: string;
  productId: string | null;
  variantId: string | null;
  orderItemId: string | null;
  movementType: string;
  quantity: string;
  sku: string | null;
  name: string;
  createdAt: string;
};

export type FinishedReceiptView = {
  movement: FinishedMovementView;
  consumption: Array<{ materialId: string; quantityG: string }>;
};

type Tx = Prisma.TransactionClient;

@Injectable()
export class FinishedInventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly costs: CostsService,
  ) {}

  async list(): Promise<{ positions: FinishedPositionView[] }> {
    const rows = await this.prisma.client.finishedInventoryMovement.findMany();
    const positions = stockPositions(rows.map(toFinishedMovement));
    return { positions: await this.labelPositions(positions) };
  }

  async movements(query: {
    productId?: string;
    orderItemId?: string;
    limit: number;
  }): Promise<{ movements: FinishedMovementView[] }> {
    const rows = await this.prisma.client.finishedInventoryMovement.findMany({
      where: {
        productId: query.productId,
        orderItemId: query.orderItemId,
      },
      include: {
        product: true,
        variant: true,
        orderItem: { include: { order: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit,
    });
    return {
      movements: rows.map((row) => ({
        id: row.id,
        productId: row.productId,
        variantId: row.variantId,
        orderItemId: row.orderItemId,
        movementType: row.movementType,
        quantity: quantity(row.quantity),
        sku: row.variant?.sku ?? row.product?.sku ?? row.orderItem?.skuSnapshot ?? null,
        name: row.orderItem
          ? `${row.orderItem.order.folio} · ${row.orderItem.descriptionSnapshot}`
          : (row.product?.name ?? "Producto"),
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  async receive(actor: AuthenticatedUser, input: FinishedReceiptInput): Promise<FinishedReceiptView> {
    return runStockTransaction(() =>
      this.prisma.client.$transaction(async (tx) => {
        // Cost-profile saves lock materials, then the product or variant. Match that order.
        const snapshot = await this.loadReceiptTarget(tx, input);
        const snapshotPlan = this.planReceipt(snapshot.product, input, snapshot.profile);
        const lockedIds = await this.materialLockSet(tx, snapshotPlan.consumption);
        await lockMaterialRows(tx, lockedIds);
        await lockFinishedRows(tx, [input.productId], []);
        if (input.variantId) {
          await tx.$queryRaw`
            SELECT "id" FROM "product_variants"
            WHERE "id" = CAST(${input.variantId} AS uuid)
            FOR UPDATE
          `;
        }

        const current = await this.loadReceiptTarget(tx, input);
        const planned = this.planReceipt(current.product, input, current.profile);
        const neededIds = await this.materialLockSet(tx, planned.consumption);
        const locked = new Set(lockedIds);
        if (neededIds.some((id) => !locked.has(id))) {
          throw apiError("conflict", "inventory_busy", "Inventory is busy. Retry the operation.");
        }
        const product = current.product;

        const allocations: Array<{ materialId: string; allocation: FifoResult }> = [];
        for (const item of planned.consumption) {
          const material = await tx.material.findUnique({ where: { id: item.materialId } });
          if (!material) throw apiError("not_found", "not_found", "Material does not exist.");
          if (!material.isActive) throw apiError("conflict", "material_inactive", "Material is inactive.");
          const lots = await tx.materialLot.findMany({ where: { materialId: material.id } });
          try {
            allocations.push({ materialId: material.id, allocation: allocateFifo(lots.map(toFifoLot), item.quantityG) });
          } catch (error) {
            rethrowCosting(error);
          }
        }

        const movement = await tx.finishedInventoryMovement.create({
          data: {
            productId: planned.movement.productId,
            variantId: planned.movement.variantId,
            orderItemId: null,
            movementType: planned.movement.movementType,
            quantity: planned.movement.quantity,
            notes: input.notes,
            userId: actor.id,
          },
          include: { product: true, variant: true },
        });

        for (const item of allocations) {
          for (const update of item.allocation.updates) {
            await tx.materialLot.update({
              where: { id: update.id },
              data: { remainingWeightG: update.remainingGrams },
            });
          }
          for (const portion of item.allocation.allocations) {
            await tx.inventoryMovement.create({
              data: {
                materialId: item.materialId,
                materialLotId: portion.lotId,
                movementType: MOVEMENT_CONSUMPTION,
                quantityG: portion.grams,
                referenceType: "finished_receipt",
                referenceId: movement.id,
                userId: actor.id,
                notes: input.notes,
              },
            });
          }
          await this.costs.recalculate(tx, { materialId: item.materialId });
        }

        await this.audit.record(tx, {
          userId: actor.id,
          action: "finished_inventory.manual_received",
          entityType: "finished_inventory_movement",
          entityId: movement.id,
          newData: {
            productId: product.id,
            variantId: input.variantId,
            quantity: planned.movement.quantity,
            consumption: planned.consumption,
          },
        });

        return {
          movement: {
            id: movement.id,
            productId: movement.productId,
            variantId: movement.variantId,
            orderItemId: movement.orderItemId,
            movementType: movement.movementType,
            quantity: quantity(movement.quantity),
            sku: movement.variant?.sku ?? movement.product?.sku ?? null,
            name: movement.product?.name ?? "Producto",
            createdAt: movement.createdAt.toISOString(),
          },
          consumption: planned.consumption,
        };
      }, transactionOptions),
    );
  }

  private async loadReceiptTarget(tx: Tx, input: FinishedReceiptInput) {
    const product = await tx.product.findUnique({ where: { id: input.productId } });
    if (!product) throw apiError("not_found", "not_found", "Product does not exist.");
    if (!product.isActive) throw apiError("conflict", "product_inactive", "Product is inactive.");
    if (input.variantId) {
      const variant = await tx.productVariant.findFirst({
        where: { id: input.variantId, productId: product.id },
      });
      if (!variant) throw apiError("bad_request", "validation", "Variant does not belong to the product.");
      if (!variant.isActive) throw apiError("conflict", "variant_inactive", "Variant is inactive.");
    }
    return { product, profile: await this.resolveProfile(tx, product.id, input.variantId) };
  }

  private planReceipt(
    product: { id: string; productType: string },
    input: FinishedReceiptInput,
    profile: { materials: Array<{ materialId: string; weightG: Prisma.Decimal }> } | null,
  ): ManualReceiptPlan {
    try {
      return planManualReceipt({
        productType: product.productType,
        productId: product.id,
        variantId: input.variantId,
        quantity: input.quantity,
        profileMaterials:
          profile?.materials.map((material) => ({
            materialId: material.materialId,
            weightG: material.weightG.toFixed(4),
          })) ?? null,
      });
    } catch (error) {
      rethrowFinished(error);
    }
  }

  private async materialLockSet(tx: Tx, consumption: ManualReceiptPlan["consumption"]): Promise<string[]> {
    const lockIds = new Set<string>();
    for (const item of consumption) {
      for (const id of await stockMaterialIds(tx, item.materialId)) lockIds.add(id);
    }
    return [...lockIds];
  }

  private async resolveProfile(tx: Tx, productId: string, variantId: string | null) {
    if (variantId) {
      const variantProfile = await tx.costProfile.findUnique({
        where: { variantId },
        include: { materials: true },
      });
      if (variantProfile) return variantProfile;
    }
    return tx.costProfile.findUnique({
      where: { productId },
      include: { materials: true },
    });
  }

  private async labelPositions(positions: StockPosition[]): Promise<FinishedPositionView[]> {
    const productIds = positions.flatMap((position) => (position.productId ? [position.productId] : []));
    const variantIds = positions.flatMap((position) => (position.variantId ? [position.variantId] : []));
    const orderItemIds = positions.flatMap((position) => (position.orderItemId ? [position.orderItemId] : []));
    const [products, variants, items] = await Promise.all([
      this.prisma.client.product.findMany({ where: { id: { in: productIds } } }),
      this.prisma.client.productVariant.findMany({ where: { id: { in: variantIds } } }),
      this.prisma.client.orderItem.findMany({
        where: { id: { in: orderItemIds } },
        include: { order: true },
      }),
    ]);
    const productById = new Map(products.map((product) => [product.id, product]));
    const variantById = new Map(variants.map((variant) => [variant.id, variant]));
    const itemById = new Map(items.map((item) => [item.id, item]));
    return positions.map((position) => {
      const product = position.productId ? productById.get(position.productId) : undefined;
      const variant = position.variantId ? variantById.get(position.variantId) : undefined;
      const item = position.orderItemId ? itemById.get(position.orderItemId) : undefined;
      if (position.orderItemId && !item) {
        throw apiError("not_found", "not_found", "Finished stock references a missing order item.");
      }
      return {
        productId: position.productId,
        variantId: position.variantId,
        orderItemId: position.orderItemId,
        scope: position.orderItemId ? "reserved" : "free",
        sku: variant?.sku ?? product?.sku ?? item?.skuSnapshot ?? null,
        name: item ? `${item.order.folio} · ${item.descriptionSnapshot}` : (product?.name ?? "Producto"),
        onHand: position.onHand,
      };
    });
  }
}
