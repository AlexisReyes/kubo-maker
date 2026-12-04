"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mutate } from "../lib/api";
import type { ManagedCustomer } from "./customers-admin";

export type CustomerHistoryEntry = {
  id: string;
  folio: string;
  status: string;
  total: string;
  createdAt: string;
};

export type CustomerHistory = {
  quotes: CustomerHistoryEntry[];
  orders: CustomerHistoryEntry[];
};

export function CustomerDetailAdmin({
  customer,
  history,
  canManage,
}: {
  customer: ManagedCustomer;
  history: CustomerHistory;
  canManage: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const result = await mutate(`/api/v1/customers/${customer.id}`, "PATCH", {
      name: form.get("name"),
      phone: form.get("phone") || null,
      email: form.get("email") || null,
      notes: form.get("notes") || null,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  async function setActive() {
    if (!canManage) return;
    setError(null);
    const result = await mutate(`/api/v1/customers/${customer.id}/active`, "PATCH", {
      isActive: !customer.isActive,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      <div className="banner">
        <p>
          <strong>{customer.name}</strong> · {customer.isActive ? "Activo" : "Inactivo"}
        </p>
        <p className="meta">
          {customer.phone ?? "Sin teléfono"} · {customer.email ?? "Sin correo"}
        </p>
        {customer.notes ? <p>{customer.notes}</p> : null}
        {canManage ? (
          <button type="button" className="secondary" onClick={() => void setActive()}>
            {customer.isActive ? "Desactivar cliente" : "Activar cliente"}
          </button>
        ) : null}
      </div>

      {canManage ? (
        <form className="form grid" method="post" onSubmit={save}>
          <h2>Editar cliente</h2>
          <label>
            Nombre
            <input name="name" required maxLength={200} defaultValue={customer.name} />
          </label>
          <label>
            Teléfono
            <input name="phone" maxLength={30} defaultValue={customer.phone ?? ""} />
          </label>
          <label>
            Correo
            <input name="email" type="email" maxLength={255} defaultValue={customer.email ?? ""} />
          </label>
          <label>
            Notas
            <input name="notes" maxLength={5000} defaultValue={customer.notes ?? ""} />
          </label>
          <button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Guardar cambios"}
          </button>
        </form>
      ) : null}

      <section className="stack">
        <h2>Historial comercial</h2>
        {history.quotes.length === 0 && history.orders.length === 0 ? (
          <p className="empty">Sin cotizaciones ni pedidos todavía.</p>
        ) : (
          <>
            <h3>Cotizaciones</h3>
            {history.quotes.length === 0 ? (
              <p className="empty">Sin cotizaciones.</p>
            ) : (
              <ul className="list">
                {history.quotes.map((quote) => (
                  <li key={quote.id}>
                    <a href={`/panel/quotes/${quote.id}`}>
                      {quote.folio} — {quote.status} — ${quote.total}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <h3>Pedidos</h3>
            {history.orders.length === 0 ? (
              <p className="empty">Sin pedidos.</p>
            ) : (
              <ul className="list">
                {history.orders.map((order) => (
                  <li key={order.id}>
                    <a href={`/panel/orders/${order.id}`}>
                      {order.folio} — {order.status} — ${order.total}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </section>
  );
}
