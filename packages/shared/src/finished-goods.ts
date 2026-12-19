import { addDecimal, compareDecimal, formatDecimal, multiplyDecimal, parseDecimal } from "./decimal";
import { lineReadyForDelivery, type LineProgressInput } from "./production";
import { PRODUCT_TYPE_STANDARD, type ProductType } from "./security-policy";

export const FINISHED_MOVEMENT_IN_QUALITY = "IN_QUALITY";
export const FINISHED_MOVEMENT_IN_MANUAL = "IN_MANUAL";
export const FINISHED_MOVEMENT_OUT_DELIVERY = "OUT_DELIVERY";
export const FINISHED_MOVEMENT_TYPES = [
  FINISHED_MOVEMENT_IN_QUALITY,
  FINISHED_MOVEMENT_IN_MANUAL,
  FINISHED_MOVEMENT_OUT_DELIVERY,
] as const;
export type FinishedMovementType = (typeof FINISHED_MOVEMENT_TYPES)[number];

const FINISHED_INBOUND_TYPES = new Set<string>([FINISHED_MOVEMENT_IN_QUALITY, FINISHED_MOVEMENT_IN_MANUAL]);

export const DELIVERY_LOCAL = "LOCAL";
export const DELIVERY_OWN_COURIER = "OWN_COURIER";
export const DELIVERY_TYPES = [DELIVERY_LOCAL, DELIVERY_OWN_COURIER] as const;
export type DeliveryType = (typeof DELIVERY_TYPES)[number];

export const DELIVERY_STATUS_DELIVERED = "DELIVERED";
export const DELIVERY_STATUSES = [DELIVERY_STATUS_DELIVERED] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const FINISHED_GOODS_CODES = [
  "invalid_quantity",
  "exceeds_ordered",
  "not_deliverable",
  "finished_unavailable",
  "empty_delivery",
  "not_stockable",
  "cost_profile_required",
] as const;
export type FinishedGoodsCode = (typeof FINISHED_GOODS_CODES)[number];

export class FinishedGoodsError extends Error {
  readonly code: FinishedGoodsCode;

  constructor(code: FinishedGoodsCode, message: string) {
    super(message);
    this.name = "FinishedGoodsError";
    this.code = code;
  }
}

export type FinishedMovement = {
  productId: string | null;
  variantId: string | null;
  orderItemId: string | null;
  movementType: FinishedMovementType;
  quantity: string;
};

export type StockPosition = {
  productId: string | null;
  variantId: string | null;
  orderItemId: string | null;
  onHand: string;
};

export type DeliveryLinePlanInput = {
  orderItemId: string;
  productId: string | null;
  variantId: string | null;
  orderedQuantity: string;
  deliveredQuantity: string;
  requestedQuantity: string;
  deliverable: boolean;
};

export type PlannedDeliveryIssue = {
  orderItemId: string;
  productId: string | null;
  variantId: string | null;
  reservationOrderItemId: string | null;
  quantity: string;
};

export type PlannedDelivery = {
  items: Array<{ orderItemId: string; quantity: string }>;
  issues: PlannedDeliveryIssue[];
};

function bucketKey(productId: string | null, variantId: string | null, orderItemId: string | null): string {
  return `${productId ?? ""}\u0000${variantId ?? ""}\u0000${orderItemId ?? ""}`;
}

function positiveQuantity(quantity: string): bigint {
  let parsed: bigint;
  try {
    parsed = parseDecimal(quantity);
  } catch {
    throw new FinishedGoodsError("invalid_quantity", "Quantity is invalid.");
  }
  if (compareDecimal(parsed, 0n) <= 0) {
    throw new FinishedGoodsError("invalid_quantity", "Quantity must be positive.");
  }
  return parsed;
}

function signedQuantity(movement: FinishedMovement): bigint {
  const quantity = positiveQuantity(movement.quantity);
  return FINISHED_INBOUND_TYPES.has(movement.movementType) ? quantity : -quantity;
}

function integerQuantity(quantity: string): bigint {
  const parsed = positiveQuantity(quantity);
  if (formatDecimal(parsed, 4).endsWith(".0000") === false) {
    throw new FinishedGoodsError("invalid_quantity", "Quantity must be a whole number.");
  }
  return parsed;
}

export type ManualReceiptMaterial = {
  materialId: string;
  weightG: string;
};

export type ManualReceiptPlan = {
  movement: FinishedMovement;
  consumption: Array<{ materialId: string; quantityG: string }>;
};

export function planManualReceipt(input: {
  productType: ProductType | string;
  productId: string;
  variantId: string | null;
  quantity: string;
  profileMaterials: readonly ManualReceiptMaterial[] | null;
}): ManualReceiptPlan {
  if (input.productType !== PRODUCT_TYPE_STANDARD) {
    throw new FinishedGoodsError("not_stockable", "Only standard products can enter finished inventory.");
  }
  const quantity = integerQuantity(input.quantity);
  if (!input.profileMaterials || input.profileMaterials.length === 0) {
    throw new FinishedGoodsError("cost_profile_required", "A cost profile with materials is required.");
  }
  return {
    movement: {
      productId: input.productId,
      variantId: input.variantId,
      orderItemId: null,
      movementType: FINISHED_MOVEMENT_IN_MANUAL,
      quantity: formatDecimal(quantity, 4),
    },
    consumption: input.profileMaterials.map((material) => ({
      materialId: material.materialId,
      quantityG: formatDecimal(multiplyDecimal(parseDecimal(material.weightG), quantity), 4),
    })),
  };
}

export function stockPositions(movements: readonly FinishedMovement[]): StockPosition[] {
  const totals = new Map<
    string,
    { productId: string | null; variantId: string | null; orderItemId: string | null; onHand: bigint }
  >();
  for (const movement of movements) {
    const key = bucketKey(movement.productId, movement.variantId, movement.orderItemId);
    const current = totals.get(key) ?? {
      productId: movement.productId,
      variantId: movement.variantId,
      orderItemId: movement.orderItemId,
      onHand: 0n,
    };
    current.onHand = addDecimal(current.onHand, signedQuantity(movement));
    totals.set(key, current);
  }
  return [...totals.values()]
    .filter((position) => compareDecimal(position.onHand, 0n) !== 0)
    .map((position) => ({
      productId: position.productId,
      variantId: position.variantId,
      orderItemId: position.orderItemId,
      onHand: formatDecimal(position.onHand, 4),
    }));
}

export function planQualityReceipt(input: {
  approved: boolean;
  alreadyReceived: boolean;
  orderItemId: string;
  productId: string | null;
  variantId: string | null;
  quantity: string;
}): FinishedMovement | null {
  if (!input.approved || input.alreadyReceived) return null;
  const quantity = positiveQuantity(input.quantity);
  return {
    productId: input.productId,
    variantId: input.variantId,
    orderItemId: input.orderItemId,
    movementType: FINISHED_MOVEMENT_IN_QUALITY,
    quantity: formatDecimal(quantity, 4),
  };
}

/** A line with jobs ships only after one is finished and approved. A catalog line with no jobs can ship from free stock. */
export function lineIsDeliverable(jobs: LineProgressInput["jobs"]): boolean {
  if (lineReadyForDelivery(jobs)) return true;
  return jobs.length === 0;
}

export function planDelivery(
  lines: readonly DeliveryLinePlanInput[],
  movements: readonly FinishedMovement[],
): PlannedDelivery {
  const onHand = new Map<string, bigint>();
  for (const position of stockPositions(movements)) {
    onHand.set(
      bucketKey(position.productId, position.variantId, position.orderItemId),
      parseDecimal(position.onHand),
    );
  }

  const items: PlannedDelivery["items"] = [];
  const issues: PlannedDeliveryIssue[] = [];
  const requestedSoFar = new Map<string, bigint>();

  for (const line of lines) {
    let requested: bigint;
    try {
      requested = parseDecimal(line.requestedQuantity);
    } catch {
      throw new FinishedGoodsError("invalid_quantity", "Delivery quantity is invalid.");
    }
    if (compareDecimal(requested, 0n) < 0) {
      throw new FinishedGoodsError("invalid_quantity", "Delivery quantity is invalid.");
    }
    if (compareDecimal(requested, 0n) === 0) continue;

    const ordered = positiveQuantity(line.orderedQuantity);
    const alreadyDelivered = parseDecimal(line.deliveredQuantity);
    const priorRequest = requestedSoFar.get(line.orderItemId) ?? 0n;
    const remaining = addDecimal(ordered, -addDecimal(alreadyDelivered, priorRequest));
    if (compareDecimal(requested, remaining) > 0) {
      throw new FinishedGoodsError(
        "exceeds_ordered",
        "Delivery quantity exceeds the remaining ordered quantity.",
      );
    }
    if (!line.deliverable) {
      throw new FinishedGoodsError("not_deliverable", "This line is not ready for delivery.");
    }

    let stillNeeded = requested;
    const reservedKey = bucketKey(line.productId, line.variantId, line.orderItemId);
    const reserved = onHand.get(reservedKey) ?? 0n;
    const fromReserved = compareDecimal(reserved, stillNeeded) >= 0 ? stillNeeded : maxZero(reserved);
    if (compareDecimal(fromReserved, 0n) > 0) {
      onHand.set(reservedKey, addDecimal(reserved, -fromReserved));
      issues.push({
        orderItemId: line.orderItemId,
        productId: line.productId,
        variantId: line.variantId,
        reservationOrderItemId: line.orderItemId,
        quantity: formatDecimal(fromReserved, 4),
      });
      stillNeeded = addDecimal(stillNeeded, -fromReserved);
    }

    if (compareDecimal(stillNeeded, 0n) > 0) {
      if (!line.productId) {
        throw new FinishedGoodsError(
          "finished_unavailable",
          "Custom lines can only ship their reserved quantity.",
        );
      }
      const freeKey = bucketKey(line.productId, line.variantId, null);
      const free = onHand.get(freeKey) ?? 0n;
      if (compareDecimal(free, stillNeeded) < 0) {
        throw new FinishedGoodsError("finished_unavailable", "Finished stock is not enough for this delivery.");
      }
      onHand.set(freeKey, addDecimal(free, -stillNeeded));
      issues.push({
        orderItemId: line.orderItemId,
        productId: line.productId,
        variantId: line.variantId,
        reservationOrderItemId: null,
        quantity: formatDecimal(stillNeeded, 4),
      });
    }

    requestedSoFar.set(line.orderItemId, addDecimal(priorRequest, requested));
    items.push({ orderItemId: line.orderItemId, quantity: formatDecimal(requested, 4) });
  }

  if (items.length === 0) {
    throw new FinishedGoodsError("empty_delivery", "A delivery needs at least one quantity.");
  }
  return { items, issues };
}

function maxZero(value: bigint): bigint {
  return compareDecimal(value, 0n) > 0 ? value : 0n;
}
