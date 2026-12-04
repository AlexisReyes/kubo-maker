import type { Order, OrderItem, Payment } from "@prisma/client";
import { calculateOrderBalance, CostingError, type BalanceResult } from "@kubo-maker/shared";
import { apiError } from "../http/api-error";
import { fixed } from "../inventory/inventory-views";

export type PaymentView = {
  id: string;
  orderId: string;
  userId: string;
  paymentMethod: string;
  amount: string;
  paidAt: string;
  reference: string | null;
  notes: string | null;
  createdAt: string;
};

export type OrderItemView = {
  id: string;
  productId: string | null;
  variantId: string | null;
  descriptionSnapshot: string;
  skuSnapshot: string | null;
  quantity: string;
  unitPrice: string;
  discountType: string | null;
  discountValue: string | null;
  discountAmount: string;
  discountReason: string | null;
  lineTotal: string;
  isCustom: boolean;
  sortOrder: number;
};

export type OrderView = {
  id: string;
  folio: string;
  customerId: string;
  customerName?: string;
  quoteId: string | null;
  quoteFolio?: string | null;
  status: string;
  subtotal: string;
  discountType: string | null;
  discountValue: string | null;
  discountAmount: string;
  discountReason: string | null;
  total: string;
  paidTotal: string;
  balance: string;
  paymentCoverage: string;
  deliveryName: string;
  deliveryPhone: string | null;
  deliveryAddress: unknown;
  createdAt: string;
  updatedAt: string;
  items: OrderItemView[];
  payments: PaymentView[];
};

export function presentPayment(payment: Payment): PaymentView {
  return {
    id: payment.id,
    orderId: payment.orderId,
    userId: payment.userId,
    paymentMethod: payment.paymentMethod,
    amount: fixed(payment.amount, 2),
    paidAt: payment.paidAt.toISOString(),
    reference: payment.reference,
    notes: payment.notes,
    createdAt: payment.createdAt.toISOString(),
  };
}

export function presentOrderItem(item: OrderItem): OrderItemView {
  return {
    id: item.id,
    productId: item.productId,
    variantId: item.variantId,
    descriptionSnapshot: item.descriptionSnapshot,
    skuSnapshot: item.skuSnapshot,
    quantity: fixed(item.quantity, 4),
    unitPrice: fixed(item.unitPrice, 2),
    discountType: item.discountType,
    discountValue: item.discountValue === null ? null : fixed(item.discountValue, 4),
    discountAmount: fixed(item.discountAmount, 2),
    discountReason: item.discountReason,
    lineTotal: fixed(item.lineTotal, 2),
    isCustom: item.isCustom,
    sortOrder: item.sortOrder,
  };
}

export function presentOrder(
  order: Order & {
    items: OrderItem[];
    payments: Payment[];
    customer?: { name: string } | null;
    quote?: { folio: string } | null;
  },
): OrderView {
  const payments = [...order.payments].sort(
    (left, right) => left.paidAt.getTime() - right.paidAt.getTime(),
  );
  let balance: BalanceResult;
  try {
    balance = calculateOrderBalance(
      fixed(order.total, 2),
      payments.map((payment) => fixed(payment.amount, 2)),
    );
  } catch (error) {
    if (error instanceof CostingError) {
      throw apiError("conflict", error.code, error.message);
    }
    throw error;
  }
  return {
    id: order.id,
    folio: order.folio,
    customerId: order.customerId,
    customerName: order.customer?.name,
    quoteId: order.quoteId,
    quoteFolio: order.quote?.folio ?? null,
    status: order.status,
    subtotal: fixed(order.subtotal, 2),
    discountType: order.discountType,
    discountValue: order.discountValue === null ? null : fixed(order.discountValue, 4),
    discountAmount: fixed(order.discountAmount, 2),
    discountReason: order.discountReason,
    total: fixed(order.total, 2),
    paidTotal: balance.paidTotal,
    balance: balance.balance,
    paymentCoverage: balance.coverage,
    deliveryName: order.deliveryName,
    deliveryPhone: order.deliveryPhone,
    deliveryAddress: order.deliveryAddress,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    items: [...order.items]
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map(presentOrderItem),
    payments: payments.map(presentPayment),
  };
}
