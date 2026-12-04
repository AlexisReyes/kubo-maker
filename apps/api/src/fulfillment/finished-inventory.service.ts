import { Injectable } from "@nestjs/common";
import { stockPositions, type StockPosition } from "@kubo-maker/shared";
import { apiError } from "../http/api-error";
import { PrismaService } from "../prisma/prisma.service";
import { quantity, toFinishedMovement } from "./fulfillment-views";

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

@Injectable()
export class FinishedInventoryService {
  constructor(private readonly prisma: PrismaService) {}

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
