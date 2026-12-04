import { Prisma } from "@prisma/client";
import type { FinishedMovement, FinishedMovementType } from "@kubo-maker/shared";

export function quantity(value: Prisma.Decimal | string | number): string {
  return new Prisma.Decimal(value).toFixed(4);
}

export function toFinishedMovement(row: {
  productId: string | null;
  variantId: string | null;
  orderItemId: string | null;
  movementType: string;
  quantity: Prisma.Decimal;
}): FinishedMovement {
  return {
    productId: row.productId,
    variantId: row.variantId,
    orderItemId: row.orderItemId,
    movementType: row.movementType as FinishedMovementType,
    quantity: quantity(row.quantity),
  };
}
