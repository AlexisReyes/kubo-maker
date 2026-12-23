"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CatalogSelect } from "@/components/catalog-select";
import { DateTimeInput } from "@/components/date-time-input";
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
import { PAYMENT_METHOD_OPTIONS } from "@/lib/payment-methods";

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
  } | null;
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
  const [pending, setPending] = useState(false);

  async function registerPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canPay) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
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
    if (!notifyResult(result, "Pago registrado.")) return;
    formElement.reset();
    router.refresh();
  }

  const paymentSummary = `Total $${order.total}. Pagado $${order.paidTotal}. Saldo $${order.balance} (${order.paymentCoverage}).`;

  return (
    <section className="grid gap-4">
      <PageHeader
        title={order.folio}
        description={[order.customerName, paymentSummary].filter(Boolean).join(" — ")}
        actions={<Badge variant="secondary">{order.status}</Badge>}
      />

      <Card>
        <CardContent className="grid gap-2 pt-6 text-sm">
          {order.quoteId ? (
            <p>
              Cotización:{" "}
              <Link href={`/panel/quotes/${order.quoteId}`} className="font-medium hover:underline">
                {order.quoteFolio ?? order.quoteId}
              </Link>
            </p>
          ) : (
            <p>Venta directa</p>
          )}
          {order.deliveryAddress ? (
            <p>
              Entrega: {order.deliveryName}
              {order.deliveryPhone ? ` · ${order.deliveryPhone}` : ""}. {order.deliveryAddress.line1}
              {order.deliveryAddress.line2 ? `, ${order.deliveryAddress.line2}` : ""},{" "}
              {order.deliveryAddress.city}, {order.deliveryAddress.state}
              {order.deliveryAddress.postalCode ? ` ${order.deliveryAddress.postalCode}` : ""}.
            </p>
          ) : (
            <p>Entrega: ya entregada.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Partidas</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Descripción</TableHead>
                <TableHead>Cant.</TableHead>
                <TableHead>P. unit.</TableHead>
                <TableHead>Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {order.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>{item.descriptionSnapshot}</TableCell>
                  <TableCell>{item.quantity}</TableCell>
                  <TableCell>${item.unitPrice}</TableCell>
                  <TableCell>${item.lineTotal}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pagos</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {order.payments.length === 0 ? (
            <EmptyState message="Sin pagos registrados." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Método</TableHead>
                  <TableHead>Importe</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Referencia</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>{payment.paymentMethod}</TableCell>
                    <TableCell>${payment.amount}</TableCell>
                    <TableCell>{payment.paidAt}</TableCell>
                    <TableCell>{payment.reference ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {canPay && order.balance !== "0.00" ? (
        <Card>
          <CardHeader>
            <CardTitle>Registrar pago</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4" onSubmit={registerPayment}>
              <Field label="Método">
                <CatalogSelect
                  name="paymentMethod"
                  required
                  defaultValue="CASH"
                  options={[...PAYMENT_METHOD_OPTIONS]}
                />
              </Field>
              <Field label="Importe">
                <Input name="amount" required defaultValue={order.balance} />
              </Field>
              <Field label="Fecha">
                <DateTimeInput
                  name="paidAt"
                  type="datetime-local"
                  defaultValue={new Date().toISOString().slice(0, 16)}
                />
              </Field>
              <Field label="Referencia">
                <Input name="reference" maxLength={150} />
              </Field>
              <Field label="Notas">
                <Input name="notes" maxLength={2000} />
              </Field>
              <Button type="submit" disabled={pending}>
                {pending ? "Registrando…" : "Registrar pago"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}