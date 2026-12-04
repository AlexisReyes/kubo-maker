"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mutate } from "../lib/api";

export type QuoteDetail = {
  id: string;
  folio: string;
  status: string;
  customerName?: string;
  subtotal: string;
  discountAmount: string;
  total: string;
  validUntil: string | null;
  notes: string | null;
  pdfStorageKey: string | null;
  orderId: string | null;
  items: Array<{
    id: string;
    description: string;
    quantity: string;
    unitPrice: string;
    discountAmount: string;
    lineTotal: string;
    isCustom: boolean;
  }>;
};

export function QuoteDetailAdmin({
  quote,
  canManage,
}: {
  quote: QuoteDetail;
  canManage: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function transition(status: string) {
    if (!canManage) return;
    setPending(true);
    setError(null);
    const result = await mutate(`/api/v1/quotes/${quote.id}/status`, "POST", { status });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  async function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const result = await mutate(`/api/v1/quotes/${quote.id}/convert`, "POST", {
      deliveryName: form.get("deliveryName"),
      deliveryPhone: form.get("deliveryPhone") || null,
      deliveryAddress: {
        line1: form.get("line1"),
        line2: form.get("line2") || null,
        city: form.get("city"),
        state: form.get("state"),
        postalCode: form.get("postalCode") || null,
        notes: form.get("addressNotes") || null,
      },
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const order = result.payload as { id: string };
    router.push(`/panel/orders/${order.id}`);
    router.refresh();
  }

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      <p>
        <strong>{quote.folio}</strong> — {quote.status}
        {quote.customerName ? ` — ${quote.customerName}` : null}
      </p>
      <p>
        Subtotal ${quote.subtotal}. Descuento ${quote.discountAmount}. Total ${quote.total}.
      </p>
      {quote.validUntil ? <p>Vigente hasta {quote.validUntil}.</p> : null}
      {quote.notes ? <p>Notas: {quote.notes}</p> : null}
      <ul className="list">
        {quote.items.map((item) => (
          <li key={item.id}>
            {item.description} × {item.quantity} @ ${item.unitPrice}
            {item.discountAmount !== "0.00" ? ` (−$${item.discountAmount})` : ""} = ${item.lineTotal}
            {item.isCustom ? " (personalizado)" : ""}
          </li>
        ))}
      </ul>

      {quote.pdfStorageKey ? (
        <p>
          <a href={`/api/v1/quotes/${quote.id}/pdf`}>Descargar PDF</a>
        </p>
      ) : null}

      {canManage && quote.status === "DRAFT" ? (
        <button type="button" disabled={pending} onClick={() => transition("SENT")}>
          Marcar como enviada
        </button>
      ) : null}
      {canManage && quote.status === "SENT" ? (
        <div className="row">
          <button type="button" disabled={pending} onClick={() => transition("ACCEPTED")}>
            Aceptar
          </button>
          <button type="button" disabled={pending} onClick={() => transition("REJECTED")}>
            Rechazar
          </button>
        </div>
      ) : null}

      {quote.orderId ? (
        <p>
          Pedido: <Link href={`/panel/orders/${quote.orderId}`}>ver pedido</Link>
        </p>
      ) : null}

      {canManage && quote.status === "ACCEPTED" && !quote.orderId ? (
        <form className="form grid" onSubmit={convert}>
          <h2>Convertir a pedido</h2>
          <label>
            Nombre de entrega
            <input name="deliveryName" required maxLength={200} defaultValue={quote.customerName ?? ""} />
          </label>
          <label>
            Teléfono
            <input name="deliveryPhone" maxLength={30} />
          </label>
          <label>
            Calle y número
            <input name="line1" required maxLength={200} />
          </label>
          <label>
            Interior / referencia
            <input name="line2" maxLength={200} />
          </label>
          <label>
            Ciudad
            <input name="city" required maxLength={100} />
          </label>
          <label>
            Estado
            <input name="state" required maxLength={100} />
          </label>
          <label>
            C.P.
            <input name="postalCode" maxLength={20} />
          </label>
          <label>
            Notas de dirección
            <input name="addressNotes" maxLength={500} />
          </label>
          <button type="submit" disabled={pending}>
            {pending ? "Convirtiendo…" : "Crear pedido"}
          </button>
        </form>
      ) : null}
    </section>
  );
}
