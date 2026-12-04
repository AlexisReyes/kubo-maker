"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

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
  const [pending, setPending] = useState(false);

  async function transition(status: string, successMessage: string) {
    if (!canManage) return;
    setPending(true);
    const result = await mutate(`/api/v1/quotes/${quote.id}/status`, "POST", { status });
    setPending(false);
    if (!notifyResult(result, successMessage)) return;
    router.refresh();
  }

  async function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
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
    if (!notifyResult(result, "Pedido creado.")) return;
    const order = result.payload as { id: string };
    router.push(`/panel/orders/${order.id}`);
    router.refresh();
  }

  const summary = `Subtotal $${quote.subtotal}. Descuento $${quote.discountAmount}. Total $${quote.total}.`;

  return (
    <section className="grid gap-4">
      <PageHeader
        title={quote.folio}
        description={[quote.customerName, summary].filter(Boolean).join(" — ")}
        actions={<Badge variant="secondary">{quote.status}</Badge>}
      />

      <Card>
        <CardContent className="grid gap-2 pt-6 text-sm">
          {quote.validUntil ? <p>Vigente hasta {quote.validUntil}.</p> : null}
          {quote.notes ? <p>Notas: {quote.notes}</p> : null}
          {quote.pdfStorageKey ? (
            <p>
              <Link href={`/api/v1/quotes/${quote.id}/pdf`} className="font-medium hover:underline">
                Descargar PDF
              </Link>
            </p>
          ) : null}
          {quote.orderId ? (
            <p>
              Pedido:{" "}
              <Link href={`/panel/orders/${quote.orderId}`} className="font-medium hover:underline">
                ver pedido
              </Link>
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Partidas</CardTitle>
        </CardHeader>
        <CardContent>
          {quote.items.length === 0 ? (
            <EmptyState message="Sin partidas." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Descripción</TableHead>
                  <TableHead>Cant.</TableHead>
                  <TableHead>P. unit.</TableHead>
                  <TableHead>Desc.</TableHead>
                  <TableHead>Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {quote.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      {item.description}
                      {item.isCustom ? " (personalizado)" : ""}
                    </TableCell>
                    <TableCell>{item.quantity}</TableCell>
                    <TableCell>${item.unitPrice}</TableCell>
                    <TableCell>{item.discountAmount !== "0.00" ? `−$${item.discountAmount}` : "—"}</TableCell>
                    <TableCell>${item.lineTotal}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {canManage && quote.status === "DRAFT" ? (
        <Button type="button" disabled={pending} onClick={() => void transition("SENT", "Cotización marcada como enviada.")}>
          Marcar como enviada
        </Button>
      ) : null}

      {canManage && quote.status === "SENT" ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={pending} onClick={() => void transition("ACCEPTED", "Cotización aceptada.")}>
            Aceptar
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => void transition("REJECTED", "Cotización rechazada.")}
          >
            Rechazar
          </Button>
        </div>
      ) : null}

      {canManage && quote.status === "ACCEPTED" && !quote.orderId ? (
        <Card>
          <CardHeader>
            <CardTitle>Convertir a pedido</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4" onSubmit={convert}>
              <Field label="Nombre de entrega">
                <Input name="deliveryName" required maxLength={200} defaultValue={quote.customerName ?? ""} />
              </Field>
              <Field label="Teléfono">
                <Input name="deliveryPhone" maxLength={30} />
              </Field>
              <Field label="Calle y número">
                <Input name="line1" required maxLength={200} />
              </Field>
              <Field label="Interior / referencia">
                <Input name="line2" maxLength={200} />
              </Field>
              <Field label="Ciudad">
                <Input name="city" required maxLength={100} />
              </Field>
              <Field label="Estado">
                <Input name="state" required maxLength={100} />
              </Field>
              <Field label="C.P.">
                <Input name="postalCode" maxLength={20} />
              </Field>
              <Field label="Notas de dirección">
                <Input name="addressNotes" maxLength={500} />
              </Field>
              <Button type="submit" disabled={pending}>
                {pending ? "Convirtiendo…" : "Crear pedido"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}