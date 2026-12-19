import { DELIVERY_LOCAL, DELIVERY_OWN_COURIER, type DeliveryType } from "@kubo-maker/shared";
import { apiError } from "./api-error";
import { parseOptionalString } from "./catalog-validation";
import { parseScaledDecimal } from "./quantity";
import { isRecord, parseUuid } from "./validation";

export type DeliveryItemInput = {
  orderItemId: string;
  quantity: string;
};

export type CreateDeliveryInput = {
  orderId: string;
  deliveryType: DeliveryType;
  notes: string | null;
  items: DeliveryItemInput[];
};

export type FinishedReceiptInput = {
  productId: string;
  variantId: string | null;
  quantity: string;
  notes: string | null;
};

export function parseCreateDelivery(body: unknown): CreateDeliveryInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Delivery data is invalid.");
  if (body.deliveryType !== DELIVERY_LOCAL && body.deliveryType !== DELIVERY_OWN_COURIER) {
    throw apiError("bad_request", "validation", "Delivery type is invalid.");
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw apiError("bad_request", "validation", "At least one delivery item is required.");
  }
  const seen = new Set<string>();
  const items = body.items.map((item, index) => {
    if (!isRecord(item)) {
      throw apiError("bad_request", "validation", `Delivery item ${index + 1} is invalid.`);
    }
    const orderItemId = parseUuid(item.orderItemId, "Order item");
    if (seen.has(orderItemId)) {
      throw apiError("bad_request", "validation", "A delivery cannot repeat an order item.");
    }
    seen.add(orderItemId);
    return {
      orderItemId,
      quantity: parseScaledDecimal(item.quantity, "Quantity", 4, { integerDigits: 10 }),
    };
  });
  return {
    orderId: parseUuid(body.orderId, "Order"),
    deliveryType: body.deliveryType,
    notes: parseOptionalString(body.notes, "Notes", 2000) ?? null,
    items,
  };
}

export function parseFinishedReceipt(body: unknown): FinishedReceiptInput {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Receipt data is invalid.");
  const quantity = parseScaledDecimal(body.quantity, "Quantity", 4, { integerDigits: 10 });
  if (!quantity.endsWith(".0000")) {
    throw apiError("bad_request", "validation", "Quantity must be a whole number.");
  }
  return {
    productId: parseUuid(body.productId, "Product"),
    variantId: body.variantId === undefined || body.variantId === null ? null : parseUuid(body.variantId, "Variant"),
    quantity,
    notes: parseOptionalString(body.notes, "Notes", 2000) ?? null,
  };
}
