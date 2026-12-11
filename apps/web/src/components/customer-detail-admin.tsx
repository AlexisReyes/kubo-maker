"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { EmptyState } from "@/components/empty-state";
import { Field, SelectControl } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";
import { PROSPECTING_LABELS, PROSPECTING_OPTIONS, type ManagedCustomer } from "./customers-admin";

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
  const [pending, setPending] = useState(false);
  const sourceLabel = customer.prospectingSource
    ? (PROSPECTING_LABELS[customer.prospectingSource] ?? customer.prospectingSource)
    : "Sin especificar";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const source = String(form.get("prospectingSource") ?? "").trim();
    setPending(true);
    const result = await mutate(`/api/v1/customers/${customer.id}`, "PATCH", {
      name: form.get("name"),
      phone: form.get("phone") || null,
      email: form.get("email") || null,
      notes: form.get("notes") || null,
      prospectingSource: source === "" ? null : source,
    });
    setPending(false);
    if (!notifyResult(result, "Cliente actualizado.")) return;
    router.refresh();
  }

  async function setActive() {
    if (!canManage) return;
    const result = await mutate(`/api/v1/customers/${customer.id}/active`, "PATCH", {
      isActive: !customer.isActive,
    });
    if (!notifyResult(result, customer.isActive ? "Cliente desactivado." : "Cliente activado.")) return;
    router.refresh();
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title={customer.name}
        description={`${customer.phone ?? "Sin teléfono"} · ${customer.email ?? "Sin correo"} · ${sourceLabel} · Vendido $${customer.totalSold}`}
        actions={
          <>
            <StatusBadge active={customer.isActive} />
            {canManage ? (
              <Button type="button" variant="outline" onClick={() => void setActive()}>
                {customer.isActive ? "Desactivar cliente" : "Activar cliente"}
              </Button>
            ) : null}
          </>
        }
      />

      {customer.notes ? (
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">{customer.notes}</p>
          </CardContent>
        </Card>
      ) : null}

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>Editar cliente</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4" method="post" onSubmit={save}>
              <Field label="Nombre">
                <Input name="name" required maxLength={200} defaultValue={customer.name} />
              </Field>
              <Field label="Teléfono">
                <Input name="phone" maxLength={30} defaultValue={customer.phone ?? ""} />
              </Field>
              <Field label="Correo">
                <Input name="email" type="email" maxLength={255} defaultValue={customer.email ?? ""} />
              </Field>
              <Field label="Fuente de prospección">
                <SelectControl name="prospectingSource" defaultValue={customer.prospectingSource ?? ""}>
                  <option value="">Sin especificar</option>
                  {PROSPECTING_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </SelectControl>
              </Field>
              <Field label="Notas">
                <Input name="notes" maxLength={5000} defaultValue={customer.notes ?? ""} />
              </Field>
              <Button type="submit" disabled={pending}>
                {pending ? "Guardando…" : "Guardar cambios"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Historial comercial</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {history.quotes.length === 0 && history.orders.length === 0 ? (
            <EmptyState message="Sin cotizaciones ni pedidos todavía." />
          ) : (
            <>
              <HistoryGroup title="Cotizaciones" emptyLabel="Sin cotizaciones." entries={history.quotes} hrefPrefix="/panel/quotes" />
              <HistoryGroup title="Pedidos" emptyLabel="Sin pedidos." entries={history.orders} hrefPrefix="/panel/orders" />
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function HistoryGroup({
  title,
  emptyLabel,
  entries,
  hrefPrefix,
}: {
  title: string;
  emptyLabel: string;
  entries: CustomerHistoryEntry[];
  hrefPrefix: string;
}) {
  return (
    <div className="grid gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyLabel}</p>
      ) : (
        <ul className="grid gap-1 text-sm">
          {entries.map((entry) => (
            <li key={entry.id}>
              <Link href={`${hrefPrefix}/${entry.id}`} className="hover:underline">
                {entry.folio} — {entry.status} — ${entry.total}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
