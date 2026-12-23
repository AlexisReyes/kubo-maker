import {
  DISCOUNT_TYPES,
  ORDER_STATUS_COMPLETED,
  ORDER_STATUS_OPEN,
  PAYMENT_METHODS,
  QUOTE_STATUSES,
  type DiscountType,
  type PaymentMethod,
  type QuoteStatus,
} from "@kubo-maker/shared";
import { parseOptionalString, parseRequiredString } from "./catalog-validation";
import { apiError } from "./api-error";
import { parseCalculation } from "./inventory-validation";
import { isRecord, parseUuid } from "./validation";
import { parseScaledDecimal } from "./quantity";

export type DiscountBody = {
  type: DiscountType | null;
  value: string | null;
  reason: string | null;
};

export type QuoteItemBody = {
  productId: string | null;
  variantId: string | null;
  description: string;
  quantity: string;
  unitPrice: string;
  isCustom: boolean;
  discount: DiscountBody;
  costInput: ReturnType<typeof parseCalculation> | null;
};

export type DeliveryAddressBody = {
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string | null;
  notes: string | null;
};

function parseDiscount(value: unknown): DiscountBody {
  if (value === undefined || value === null) {
    return { type: null, value: null, reason: null };
  }
  if (!isRecord(value)) throw apiError("bad_request", "validation", "Discount is invalid.");
  const type =
    value.type === undefined || value.type === null || value.type === ""
      ? null
      : ((DISCOUNT_TYPES as readonly string[]).includes(String(value.type))
          ? (value.type as DiscountType)
          : null);
  if (value.type !== undefined && value.type !== null && value.type !== "" && type === null) {
    throw apiError("bad_request", "validation", "Discount type is invalid.");
  }
  const reason = parseOptionalString(value.reason, "Discount reason", 500) ?? null;
  if (!type) {
    if (value.value !== undefined && value.value !== null && value.value !== "") {
      throw apiError("bad_request", "validation", "Discount value requires a type.");
    }
    return { type: null, value: null, reason };
  }
  const valueRaw = value.value;
  if (valueRaw === undefined || valueRaw === null || valueRaw === "") {
    throw apiError("bad_request", "validation", "Discount value is required.");
  }
  return {
    type,
    value: parseScaledDecimal(valueRaw, "Discount value", type === "PERCENT" ? 4 : 2, {
      allowZero: true,
      integerDigits: 12,
    }),
    reason,
  };
}

function parseCostInput(value: unknown): ReturnType<typeof parseCalculation> | null {
  if (value === undefined || value === null) return null;
  return { ...parseCalculation(value), saveProfile: false };
}

export function parseQuoteItem(body: unknown): QuoteItemBody {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Quote item is invalid.");
  const productId =
    body.productId === undefined || body.productId === null || body.productId === ""
      ? null
      : parseUuid(body.productId, "Product");
  const variantId =
    body.variantId === undefined || body.variantId === null || body.variantId === ""
      ? null
      : parseUuid(body.variantId, "Variant");
  const isCustom = body.isCustom === true || (!productId && !variantId);
  if (isCustom && (productId || variantId)) {
    throw apiError("bad_request", "validation", "A custom line cannot reference a catalog product.");
  }
  if (!isCustom && !productId && !variantId) {
    throw apiError("bad_request", "validation", "A catalog line needs a product or variant.");
  }
  const costInput = parseCostInput(body.costInput);
  if (isCustom && !costInput) {
    throw apiError("bad_request", "validation", "A custom line requires a cost recipe.");
  }
  return {
    productId,
    variantId,
    description: parseRequiredString(body.description, "Description", 2000),
    quantity: parseScaledDecimal(body.quantity, "Quantity", 4, { integerDigits: 10 }),
    unitPrice: parseScaledDecimal(body.unitPrice, "Unit price", 2, { allowZero: true, integerDigits: 12 }),
    isCustom,
    discount: parseDiscount(body.discount),
    costInput,
  };
}

export function parseQuoteDraft(body: unknown): {
  customerId: string;
  notes: string | null;
  validUntil: string | null;
  discount: DiscountBody;
  items: QuoteItemBody[];
} {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Quote data is invalid.");
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
    throw apiError("bad_request", "validation", "Quote items are invalid.");
  }
  return {
    customerId: parseUuid(body.customerId, "Customer"),
    notes: parseOptionalString(body.notes, "Notes", 5000) ?? null,
    validUntil: parseOptionalDate(body.validUntil),
    discount: parseDiscount(body.discount),
    items: body.items.map(parseQuoteItem),
  };
}

export function parseQuoteStatusBody(body: unknown): { status: QuoteStatus } {
  if (!isRecord(body) || typeof body.status !== "string") {
    throw apiError("bad_request", "validation", "Quote status is invalid.");
  }
  if (!(QUOTE_STATUSES as readonly string[]).includes(body.status)) {
    throw apiError("bad_request", "validation", "Quote status is invalid.");
  }
  return { status: body.status as QuoteStatus };
}

export function parseConvertQuote(body: unknown): {
  deliveryName: string;
  deliveryPhone: string | null;
  deliveryAddress: DeliveryAddressBody;
} {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Conversion data is invalid.");
  if (!isRecord(body.deliveryAddress)) {
    throw apiError("bad_request", "validation", "Delivery address is invalid.");
  }
  const address = body.deliveryAddress;
  return {
    deliveryName: parseRequiredString(body.deliveryName, "Delivery name", 200),
    deliveryPhone: parseOptionalString(body.deliveryPhone, "Delivery phone", 30) ?? null,
    deliveryAddress: {
      line1: parseRequiredString(address.line1, "Address line", 200),
      line2: parseOptionalString(address.line2, "Address line 2", 200) ?? null,
      city: parseRequiredString(address.city, "City", 100),
      state: parseRequiredString(address.state, "State", 100),
      postalCode: parseOptionalString(address.postalCode, "Postal code", 20) ?? null,
      notes: parseOptionalString(address.notes, "Address notes", 500) ?? null,
    },
  };
}

export type PaymentFields = {
  paymentMethod: PaymentMethod;
  amount: string;
  paidAt: string;
  reference: string | null;
  notes: string | null;
};

export function parseCreatePayment(body: unknown): PaymentFields & { orderId: string } {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Payment data is invalid.");
  return {
    orderId: parseUuid(body.orderId, "Order"),
    ...parsePaymentFields(body),
  };
}

export type DirectOrderItemBody = {
  productId: string | null;
  variantId: string | null;
  description: string;
  quantity: string;
  unitPrice: string;
  isCustom: boolean;
};

export type DirectOrderBody = {
  customerId: string;
  status: typeof ORDER_STATUS_OPEN | typeof ORDER_STATUS_COMPLETED;
  items: DirectOrderItemBody[];
  delivery: {
    deliveryName: string;
    deliveryPhone: string | null;
    deliveryAddress: DeliveryAddressBody;
  } | null;
  payment: PaymentFields | null;
};

export function parseDirectOrder(body: unknown): DirectOrderBody {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Order data is invalid.");
  if (body.status !== ORDER_STATUS_OPEN && body.status !== ORDER_STATUS_COMPLETED) {
    throw apiError("bad_request", "validation", "Order status is invalid.");
  }
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
    throw apiError("bad_request", "validation", "Order items are invalid.");
  }
  const status = body.status;
  const delivery = body.delivery === undefined || body.delivery === null ? null : parseDelivery(body.delivery);
  const payment = body.payment === undefined || body.payment === null ? null : parsePaymentFields(body.payment);
  if (status === ORDER_STATUS_COMPLETED && !payment) {
    throw apiError("bad_request", "validation", "A delivered sale requires a payment.");
  }
  if (status === ORDER_STATUS_OPEN && !delivery) {
    throw apiError("bad_request", "validation", "A pending sale requires delivery data.");
  }
  return {
    customerId: parseUuid(body.customerId, "Customer"),
    status,
    items: body.items.map(parseDirectOrderItem),
    delivery: status === ORDER_STATUS_COMPLETED ? null : delivery,
    payment,
  };
}

function parseDirectOrderItem(body: unknown): DirectOrderItemBody {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Order item is invalid.");
  const productId =
    body.productId === undefined || body.productId === null || body.productId === ""
      ? null
      : parseUuid(body.productId, "Product");
  const variantId =
    body.variantId === undefined || body.variantId === null || body.variantId === ""
      ? null
      : parseUuid(body.variantId, "Variant");
  const isCustom = !productId && !variantId;
  return {
    productId,
    variantId,
    description: parseRequiredString(body.description, "Description", 2000),
    quantity: parseScaledDecimal(body.quantity, "Quantity", 4, { integerDigits: 10 }),
    unitPrice: parseScaledDecimal(body.unitPrice, "Unit price", 2, { allowZero: true, integerDigits: 12 }),
    isCustom,
  };
}

function parseDelivery(body: unknown): {
  deliveryName: string;
  deliveryPhone: string | null;
  deliveryAddress: DeliveryAddressBody;
} {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Delivery data is invalid.");
  return parseConvertQuote(body);
}

function parsePaymentFields(body: unknown): PaymentFields {
  if (!isRecord(body)) throw apiError("bad_request", "validation", "Payment data is invalid.");
  if (typeof body.paymentMethod !== "string" || !(PAYMENT_METHODS as readonly string[]).includes(body.paymentMethod)) {
    throw apiError("bad_request", "validation", "Payment method is invalid.");
  }
  return {
    paymentMethod: body.paymentMethod as PaymentMethod,
    amount: parseScaledDecimal(body.amount, "Amount", 2, { integerDigits: 12 }),
    paidAt: parseRequiredTimestamp(body.paidAt),
    reference: parseOptionalString(body.reference, "Reference", 150) ?? null,
    notes: parseOptionalString(body.notes, "Notes", 2000) ?? null,
  };
}

function parseOptionalDate(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw apiError("bad_request", "validation", "Valid until date is invalid.");
  }
  return value;
}

function parseRequiredTimestamp(value: unknown): string {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    throw apiError("bad_request", "validation", "Payment date is invalid.");
  }
  return new Date(value).toISOString();
}

export function hasDiscount(discount: DiscountBody): boolean {
  return discount.type !== null;
}
