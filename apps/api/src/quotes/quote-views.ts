import type { Quote, QuoteItem } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { fixed } from "../inventory/inventory-views";

export type QuoteItemView = {
  id: string;
  productId: string | null;
  variantId: string | null;
  description: string;
  skuSnapshot: string | null;
  quantity: string;
  unitPrice: string;
  discountType: string | null;
  discountValue: string | null;
  discountAmount: string;
  discountReason: string | null;
  lineTotal: string;
  isCustom: boolean;
  costInput: unknown;
  sortOrder: number;
};

export type QuoteView = {
  id: string;
  folio: string;
  customerId: string;
  customerName?: string;
  userId: string;
  status: string;
  subtotal: string;
  discountType: string | null;
  discountValue: string | null;
  discountAmount: string;
  discountReason: string | null;
  total: string;
  validUntil: string | null;
  notes: string | null;
  pdfStorageKey: string | null;
  createdAt: string;
  updatedAt: string;
  items: QuoteItemView[];
  orderId?: string | null;
};

function dateOnly(value: Date | null): string | null {
  if (!value) return null;
  return value.toISOString().slice(0, 10);
}

export function presentQuoteItem(item: QuoteItem): QuoteItemView {
  return {
    id: item.id,
    productId: item.productId,
    variantId: item.variantId,
    description: item.description,
    skuSnapshot: item.skuSnapshot,
    quantity: fixed(item.quantity, 4),
    unitPrice: fixed(item.unitPrice, 2),
    discountType: item.discountType,
    discountValue: item.discountValue === null ? null : fixed(item.discountValue, 4),
    discountAmount: fixed(item.discountAmount, 2),
    discountReason: item.discountReason,
    lineTotal: fixed(item.lineTotal, 2),
    isCustom: item.isCustom,
    costInput: item.costInput,
    sortOrder: item.sortOrder,
  };
}

export function presentQuote(
  quote: Quote & {
    items: QuoteItem[];
    customer?: { name: string } | null;
    order?: { id: string } | null;
  },
): QuoteView {
  return {
    id: quote.id,
    folio: quote.folio,
    customerId: quote.customerId,
    customerName: quote.customer?.name,
    userId: quote.userId,
    status: quote.status,
    subtotal: fixed(quote.subtotal, 2),
    discountType: quote.discountType,
    discountValue: quote.discountValue === null ? null : fixed(quote.discountValue, 4),
    discountAmount: fixed(quote.discountAmount, 2),
    discountReason: quote.discountReason,
    total: fixed(quote.total, 2),
    validUntil: dateOnly(quote.validUntil),
    notes: quote.notes,
    pdfStorageKey: quote.pdfStorageKey,
    createdAt: quote.createdAt.toISOString(),
    updatedAt: quote.updatedAt.toISOString(),
    items: [...quote.items]
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map(presentQuoteItem),
    orderId: quote.order?.id ?? null,
  };
}

export function decimal(value: string): Prisma.Decimal {
  return new Prisma.Decimal(value);
}
