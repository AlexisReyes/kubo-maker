"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mutate } from "../lib/api";

export type OrderDetail = {
  id: string;
  folio: string;
  status: string;
  customerName?: string;
  quoteId: string | null;
  quoteFolio?: string | null;
  subtotal: string;
  discountAmount: string;
  total: string;
  paidTotal: string;
  balance: string;
  paymentCoverage: string;
  deliveryName: string;
  deliveryPhone: string | null;
  deliveryAddress: {
    line1: string;
    line2: string | null;
    city: string;
    state: string;
    postalCode: string | null;
    notes: string | null;
  };
  items: Array<{
    id: string;
    descriptionSnapshot: string;
    quantity: string;
    unitPrice: string;
    lineTotal: string;
  }>;
  payments: Array<{
    id: string;
    paymentMethod: string;
    amount: string;
    paidAt: string;
    reference: string | null;
  }>;
};

export function OrderDetailAdmin({
  order,
  canPay,
}: {
  order: OrderDetail;
  canPay: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function registerPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canPay) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setError(null);
    const paidAtLocal = String(form.get("paidAt") || "");
    const paidAt = paidAtLocal ? new Date(paidAtLocal).toISOString() : new Date().toISOString();
    const result = await mutate("/api/v1/payments", "POST", {
      orderId: order.id,
      paymentMethod: form.get("paymentMethod"),
      amount: form.get("amount"),
      paidAt,
      reference: form.get("reference") || null,
      notes: form.get("notes") || null,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    formElement.reset();
    router.refresh();
  }

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      <p>
        <strong>{order.folio}</strong> — {order.status}
        {order.customerName ? ` — ${order.customerName}` : null}
      </p>
      {order.quoteId ? (
        <p>
          Cotización: <Link href={`/panel/quotes/${order.quoteId}`}>{order.quoteFolio ?? order.quoteId}</Link>
        </p>
      ) : null}
      <p>
        Total ${order.total}. Pagado ${order.paidTotal}. Saldo ${order.balance} ({order.paymentCoverage}).
      </p>
      <p>
        Entrega: {order.deliveryName}
        {order.deliveryPhone ? ` · ${order.deliveryPhone}` : ""}. {order.deliveryAddress.line1}
        {order.deliveryAddress.line2 ? `, ${order.deliveryAddress.line2}` : ""},{" "}
        {order.deliveryAddress.city}, {order.deliveryAddress.state}
        {order.deliveryAddress.postalCode ? ` ${order.deliveryAddress.postalCode}` : ""}.
      </p>

      <h2>Partidas</h2>
      <ul className="list">
        {order.items.map((item) => (
          <li key={item.id}>
            {item.descriptionSnapshot} × {item.quantity} @ ${item.unitPrice} = ${item.lineTotal}
          </li>
        ))}
      </ul>

      <h2>Pagos</h2>
      <ul className="list">
        {order.payments.map((payment) => (
          <li key={payment.id}>
            {payment.paymentMethod} — ${payment.amount} — {payment.paidAt}
            {payment.reference ? ` — ${payment.reference}` : ""}
          </li>
        ))}
      </ul>
      {order.payments.length === 0 ? <p className="empty">Sin pagos registrados.</p> : null}

      {canPay && order.balance !== "0.00" ? (
        <form className="form grid" onSubmit={registerPayment}>
          <h2>Registrar pago</h2>
          <label>
            Método
            <select name="paymentMethod" required defaultValue="CASH">
              <option value="CASH">Efectivo</option>
              <option value="BANK_TRANSFER">Transferencia</option>
              <option value="CARD">Tarjeta</option>
            </select>
          </label>
          <label>
            Importe
            <input name="amount" required defaultValue={order.balance} />
          </label>
          <label>
            Fecha
            <input
              name="paidAt"
              type="datetime-local"
              defaultValue={new Date().toISOString().slice(0, 16)}
            />
          </label>
          <label>
            Referencia
            <input name="reference" maxLength={150} />
          </label>
          <label>
            Notas
            <input name="notes" maxLength={2000} />
          </label>
          <button type="submit" disabled={pending}>
            {pending ? "Registrando…" : "Registrar pago"}
          </button>
        </form>
      ) : null}
    </section>
  );
}
