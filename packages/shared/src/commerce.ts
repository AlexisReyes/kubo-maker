import {
  CostingError,
  addDecimal,
  compareDecimal,
  formatDecimal,
  multiplyDecimal,
  parseDecimal,
  roundMoney,
} from "./decimal";

export const DISCOUNT_PERCENT = "PERCENT";
export const DISCOUNT_FIXED = "FIXED";
export const DISCOUNT_TYPES = [DISCOUNT_PERCENT, DISCOUNT_FIXED] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export const QUOTE_STATUS_DRAFT = "DRAFT";
export const QUOTE_STATUS_SENT = "SENT";
export const QUOTE_STATUS_ACCEPTED = "ACCEPTED";
export const QUOTE_STATUS_REJECTED = "REJECTED";
export const QUOTE_STATUS_EXPIRED = "EXPIRED";
export const QUOTE_STATUSES = [
  QUOTE_STATUS_DRAFT,
  QUOTE_STATUS_SENT,
  QUOTE_STATUS_ACCEPTED,
  QUOTE_STATUS_REJECTED,
  QUOTE_STATUS_EXPIRED,
] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

export const ORDER_STATUS_OPEN = "OPEN";
export const ORDER_STATUS_COMPLETED = "COMPLETED";
export const ORDER_STATUSES = [ORDER_STATUS_OPEN, ORDER_STATUS_COMPLETED] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PROSPECTING_FACEBOOK = "FACEBOOK";
export const PROSPECTING_WHATSAPP = "WHATSAPP";
export const PROSPECTING_INSTAGRAM = "INSTAGRAM";
export const PROSPECTING_PERSONAL = "PERSONAL";
export const PROSPECTING_OTHER = "OTHER";
export const PROSPECTING_SOURCES = [
  PROSPECTING_FACEBOOK,
  PROSPECTING_WHATSAPP,
  PROSPECTING_INSTAGRAM,
  PROSPECTING_PERSONAL,
  PROSPECTING_OTHER,
] as const;
export type ProspectingSource = (typeof PROSPECTING_SOURCES)[number];

export const PAYMENT_CASH = "CASH";
export const PAYMENT_BANK_TRANSFER = "BANK_TRANSFER";
export const PAYMENT_CARD = "CARD";
export const PAYMENT_METHODS = [PAYMENT_CASH, PAYMENT_BANK_TRANSFER, PAYMENT_CARD] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_COVERAGE_UNPAID = "UNPAID";
export const PAYMENT_COVERAGE_PARTIAL = "PARTIAL";
export const PAYMENT_COVERAGE_PAID = "PAID";
export const PAYMENT_COVERAGES = [
  PAYMENT_COVERAGE_UNPAID,
  PAYMENT_COVERAGE_PARTIAL,
  PAYMENT_COVERAGE_PAID,
] as const;
export type PaymentCoverage = (typeof PAYMENT_COVERAGES)[number];

export type DiscountInput = {
  type: DiscountType | null;
  value: string | null;
  reason?: string | null;
};

export type LineInput = {
  quantity: string;
  unitPrice: string;
  discount: DiscountInput;
};

export type LineTotals = {
  discountAmount: string;
  lineTotal: string;
  extended: string;
};

export type DocumentTotals = {
  lines: LineTotals[];
  subtotal: string;
  discountAmount: string;
  total: string;
};

export type BalanceResult = {
  paidTotal: string;
  balance: string;
  coverage: PaymentCoverage;
};

function parseMoney(value: string, label: string): bigint {
  try {
    return roundMoney(parseDecimal(value));
  } catch {
    throw new CostingError("invalid_decimal", `${label} is invalid.`);
  }
}

function parseNonNegativeMoney(value: string, label: string): bigint {
  const amount = parseMoney(value, label);
  if (compareDecimal(amount, 0n) < 0) {
    throw new CostingError("invalid_quantity", `${label} must be non-negative.`);
  }
  return amount;
}

function parsePositiveMoney(value: string, label: string): bigint {
  const amount = parseMoney(value, label);
  if (compareDecimal(amount, 0n) <= 0) {
    throw new CostingError("invalid_quantity", `${label} must be greater than zero.`);
  }
  return amount;
}

function parsePositiveQuantity(value: string): bigint {
  const quantity = parseDecimal(value);
  if (compareDecimal(quantity, 0n) <= 0) {
    throw new CostingError("invalid_quantity", "Quantity must be greater than zero.");
  }
  return quantity;
}

export function calculateLineDiscount(
  extended: string,
  discount: DiscountInput,
): { discountAmount: string; lineTotal: string } {
  const base = parseNonNegativeMoney(extended, "Extended");
  if (!discount.type) {
    if (discount.value !== null && discount.value !== undefined && discount.value !== "") {
      throw new CostingError("invalid_decimal", "Discount value requires a type.");
    }
    return { discountAmount: "0.00", lineTotal: formatDecimal(base, 2) };
  }
  if (discount.value === null || discount.value === undefined || discount.value === "") {
    throw new CostingError("invalid_decimal", "Discount value is required.");
  }
  let amount: bigint;
  if (discount.type === DISCOUNT_FIXED) {
    amount = parseNonNegativeMoney(discount.value, "Discount");
  } else if (discount.type === DISCOUNT_PERCENT) {
    const percent = parseDecimal(discount.value);
    if (compareDecimal(percent, 0n) < 0 || compareDecimal(percent, parseDecimal("100")) > 0) {
      throw new CostingError("invalid_margin", "Discount percent must be between 0 and 100.");
    }
    amount = roundMoney(multiplyDecimal(base, multiplyDecimal(percent, parseDecimal("0.01"))));
  } else {
    throw new CostingError("invalid_decimal", "Discount type is invalid.");
  }
  if (compareDecimal(amount, base) > 0) {
    throw new CostingError("invalid_quantity", "Discount cannot exceed the line amount.");
  }
  return {
    discountAmount: formatDecimal(amount, 2),
    lineTotal: formatDecimal(addDecimal(base, -amount), 2),
  };
}

export function calculateLineTotals(line: LineInput): LineTotals {
  const quantity = parsePositiveQuantity(line.quantity);
  const unitPrice = parseNonNegativeMoney(line.unitPrice, "Unit price");
  const extended = roundMoney(multiplyDecimal(quantity, unitPrice));
  const discounted = calculateLineDiscount(formatDecimal(extended, 2), line.discount);
  return {
    extended: formatDecimal(extended, 2),
    discountAmount: discounted.discountAmount,
    lineTotal: discounted.lineTotal,
  };
}

export function calculateDocumentTotals(
  lines: readonly LineInput[],
  documentDiscount: DiscountInput,
): DocumentTotals {
  if (lines.length === 0) {
    throw new CostingError("invalid_quantity", "At least one line is required.");
  }
  const computed = lines.map(calculateLineTotals);
  let subtotal = 0n;
  for (const line of computed) {
    subtotal = addDecimal(subtotal, parseMoney(line.lineTotal, "Line total"));
  }
  const discounted = calculateLineDiscount(formatDecimal(subtotal, 2), documentDiscount);
  return {
    lines: computed,
    subtotal: formatDecimal(subtotal, 2),
    discountAmount: discounted.discountAmount,
    total: discounted.lineTotal,
  };
}

export function calculateOrderBalance(total: string, paymentAmounts: readonly string[]): BalanceResult {
  const orderTotal = parseNonNegativeMoney(total, "Order total");
  let paid = 0n;
  for (const amount of paymentAmounts) {
    paid = addDecimal(paid, parsePositiveMoney(amount, "Payment"));
  }
  if (compareDecimal(paid, orderTotal) > 0) {
    throw new CostingError("invalid_quantity", "Payments cannot exceed the order total.");
  }
  const balance = addDecimal(orderTotal, -paid);
  let coverage: PaymentCoverage = PAYMENT_COVERAGE_UNPAID;
  if (compareDecimal(balance, 0n) === 0) {
    coverage = PAYMENT_COVERAGE_PAID;
  } else if (compareDecimal(paid, 0n) > 0) {
    coverage = PAYMENT_COVERAGE_PARTIAL;
  }
  return {
    paidTotal: formatDecimal(paid, 2),
    balance: formatDecimal(balance, 2),
    coverage,
  };
}

export function formatDocumentFolio(prefix: "COT" | "PED", value: number): string {
  if (!Number.isInteger(value) || value < 1) {
    throw new CostingError("invalid_quantity", "Sequence value must be a positive integer.");
  }
  return `${prefix}-${String(value).padStart(6, "0")}`;
}

export function canTransitionQuote(from: QuoteStatus, to: QuoteStatus): boolean {
  if (from === to) return false;
  if (from === QUOTE_STATUS_DRAFT && to === QUOTE_STATUS_SENT) return true;
  if (from === QUOTE_STATUS_SENT && (to === QUOTE_STATUS_ACCEPTED || to === QUOTE_STATUS_REJECTED || to === QUOTE_STATUS_EXPIRED)) {
    return true;
  }
  return false;
}
