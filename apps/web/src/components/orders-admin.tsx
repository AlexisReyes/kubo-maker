"use client";

import Link from "next/link";

export type OrderSummary = {
  id: string;
  folio: string;
  customerName?: string;
  status: string;
  total: string;
  balance: string;
  paymentCoverage: string;
  createdAt: string;
};

export function OrdersAdmin({ orders }: { orders: OrderSummary[] }) {
  return (
    <section className="stack">
      <ul className="list">
        {orders.map((order) => (
          <li key={order.id}>
            <Link href={`/panel/orders/${order.id}`}>
              {order.folio} — {order.customerName ?? "Cliente"} — {order.status} — total $
              {order.total} — saldo ${order.balance} ({order.paymentCoverage})
            </Link>
          </li>
        ))}
      </ul>
      {orders.length === 0 ? <p className="empty">No hay pedidos todavía.</p> : null}
    </section>
  );
}
