"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mutate } from "../lib/api";

export type EligibleOrder = {
  id: string;
  folio: string;
  customerName: string;
  createdAt: string;
  items: Array<{ id: string; description: string; skuSnapshot: string | null; quantity: string }>;
};

export type ProductionOrderSummary = {
  id: string;
  folio: string;
  orderFolio?: string;
  customerName?: string;
  status: string;
  createdAt: string;
  canClose: boolean;
};

export function ProductionAdmin({
  orders,
  eligible,
  canManage,
}: {
  orders: ProductionOrderSummary[];
  eligible: EligibleOrder[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [orderId, setOrderId] = useState(eligible[0]?.id ?? "");

  async function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !orderId) return;
    setPending(true);
    setError(null);
    const result = await mutate("/api/v1/production/orders", "POST", { orderId });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const created = result.payload as { id: string };
    router.push(`/panel/production/${created.id}`);
    router.refresh();
  }

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      {canManage ? (
        <form className="form stack" onSubmit={createOrder}>
          <h2>Nueva orden de fabricación</h2>
          {eligible.length === 0 ? (
            <p className="empty">No hay pedidos abiertos sin orden de fabricación.</p>
          ) : (
            <>
              <label>
                Pedido
                <select name="orderId" value={orderId} onChange={(event) => setOrderId(event.target.value)} required>
                  {eligible.map((order) => (
                    <option key={order.id} value={order.id}>
                      {order.folio} — {order.customerName} ({order.items.length} partidas)
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" disabled={pending}>
                Crear orden
              </button>
            </>
          )}
        </form>
      ) : null}

      <h2>Órdenes</h2>
      <ul className="list">
        {orders.map((order) => (
          <li key={order.id}>
            <Link href={`/panel/production/${order.id}`}>
              {order.folio} — {order.orderFolio ?? order.id} — {order.customerName ?? "Cliente"} — {order.status}
            </Link>
          </li>
        ))}
      </ul>
      {orders.length === 0 ? <p className="empty">No hay órdenes de fabricación todavía.</p> : null}
    </section>
  );
}
