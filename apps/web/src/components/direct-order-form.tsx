"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { CatalogSelect } from "@/components/catalog-select";
import { CustomerCreateDialog, type CreatedCustomer } from "@/components/customer-create-dialog";
import { DateTimeInput } from "@/components/date-time-input";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";
import { localDateTimeValue, PAYMENT_METHOD_OPTIONS } from "@/lib/payment-methods";
import type { ManagedCustomerOption, ManagedProductOption } from "@/components/quotes-admin";

const MAX_ORDER_ITEMS = 50;
const CUSTOM_LINE = "custom";

type OrderLine = {
  key: string;
  productId: string;
  description: string;
  quantity: string;
  unitPrice: string;
};

function emptyLine(key: string): OrderLine {
  return { key, productId: "", description: "", quantity: "1", unitPrice: "" };
}

export function DirectOrderForm({
  customers: initialCustomers,
  products,
  canCreateCustomer,
}: {
  customers: ManagedCustomerOption[];
  products: ManagedProductOption[];
  canCreateCustomer: boolean;
}) {
  const router = useRouter();
  const rowKey = useRef(1);
  const [pending, setPending] = useState(false);
  const [customers, setCustomers] = useState(initialCustomers);
  const [customerId, setCustomerId] = useState("");
  const [status, setStatus] = useState<"OPEN" | "COMPLETED">("COMPLETED");
  const [includePayment, setIncludePayment] = useState(true);
  const [lines, setLines] = useState<OrderLine[]>([emptyLine("line-0")]);
  const activeCustomers = customers.filter((customer) => customer.isActive);
  const activeProducts = products.filter((product) => product.isActive);
  const productOptions = [
    { value: "", label: "Selecciona…" },
    { value: CUSTOM_LINE, label: "Concepto libre" },
    ...activeProducts.map((product) => ({
      value: product.id,
      label: `${product.name} (${product.sku}) — $${product.salePrice}`,
    })),
  ];

  function updateLine(key: string, patch: Partial<OrderLine>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function addLine() {
    if (lines.length >= MAX_ORDER_ITEMS) {
      toast.error("No se pueden agregar más de 50 partidas.");
      return;
    }
    const key = `line-${rowKey.current}`;
    rowKey.current += 1;
    setLines((current) => [...current, emptyLine(key)]);
  }

  function removeLine(key: string) {
    setLines((current) => (current.length <= 1 ? current : current.filter((line) => line.key !== key)));
  }

  function handleCustomerCreated(customer: CreatedCustomer) {
    setCustomers((current) => {
      if (current.some((item) => item.id === customer.id)) {
        return current.map((item) => (item.id === customer.id ? { ...item, ...customer } : item));
      }
      return [...current, customer];
    });
    setCustomerId(customer.id);
  }

  function handleStatus(next: string) {
    const value = next === "OPEN" ? "OPEN" : "COMPLETED";
    setStatus(value);
    setIncludePayment(value === "COMPLETED");
  }

  async function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customerId) {
      toast.error("Selecciona un cliente.");
      return;
    }
    const items = [];
    for (const line of lines) {
      if (!line.productId) {
        toast.error("Selecciona un producto o un concepto libre en cada partida.");
        return;
      }
      const quantity = line.quantity.trim() || "1";
      if (line.productId === CUSTOM_LINE) {
        const description = line.description.trim();
        const unitPrice = line.unitPrice.trim();
        if (!description || !unitPrice) {
          toast.error("El concepto libre necesita descripción y precio.");
          return;
        }
        items.push({
          productId: null,
          variantId: null,
          description,
          quantity,
          unitPrice,
        });
        continue;
      }
      const product = activeProducts.find((item) => item.id === line.productId);
      if (!product) {
        toast.error("Selecciona un producto en cada partida.");
        return;
      }
      items.push({
        productId: product.id,
        variantId: null,
        description: product.name,
        quantity,
        unitPrice: line.unitPrice.trim() || product.salePrice,
      });
    }
    const form = new FormData(event.currentTarget);
    const paidAtLocal = String(form.get("paidAt") || "");
    const paymentNeeded = status === "COMPLETED" || includePayment;
    setPending(true);
    try {
      const result = await mutate<{ id: string }>("/api/v1/orders", "POST", {
        customerId,
        status,
        items,
        delivery:
          status === "OPEN"
            ? {
                deliveryName: String(form.get("deliveryName") || ""),
                deliveryPhone: String(form.get("deliveryPhone") || "") || null,
                deliveryAddress: {
                  line1: String(form.get("line1") || ""),
                  line2: String(form.get("line2") || "") || null,
                  city: String(form.get("city") || ""),
                  state: String(form.get("state") || ""),
                  postalCode: String(form.get("postalCode") || "") || null,
                  notes: String(form.get("addressNotes") || "") || null,
                },
              }
            : null,
        payment: paymentNeeded
          ? {
              paymentMethod: form.get("paymentMethod"),
              amount: form.get("amount"),
              paidAt: paidAtLocal ? new Date(paidAtLocal).toISOString() : new Date().toISOString(),
              reference: form.get("reference") || null,
              notes: form.get("paymentNotes") || null,
            }
          : null,
      });
      if (!notifyResult(result, "Venta registrada.")) return;
      const created = result.payload;
      if (!created) return;
      router.push(`/panel/orders/${created.id}`);
      router.refresh();
    } catch {
      toast.error("No se pudo registrar la venta.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Venta directa"
        description="Registra un pedido sin cotización previa."
        actions={
          <Button type="button" variant="outline" asChild>
            <Link href="/panel/orders">Cancelar</Link>
          </Button>
        }
      />

      <form
        className="grid gap-4"
        onSubmit={(event) => {
          if (event.target !== event.currentTarget) return;
          void createOrder(event);
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle>Datos de la venta</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label="Cliente">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <CatalogSelect
                  className="sm:flex-1"
                  name="customerId"
                  required
                  value={customerId}
                  onValueChange={setCustomerId}
                  options={[
                    { value: "", label: "Selecciona…" },
                    ...activeCustomers.map((customer) => ({ value: customer.id, label: customer.name })),
                  ]}
                />
                {canCreateCustomer ? (
                  <CustomerCreateDialog triggerVariant="outline" onCreated={handleCustomerCreated} />
                ) : null}
              </div>
            </Field>
            <Field label="Situación">
              <CatalogSelect
                name="status"
                required
                value={status}
                onValueChange={handleStatus}
                options={[
                  { value: "COMPLETED", label: "Ya entregada" },
                  { value: "OPEN", label: "Pendiente" },
                ]}
              />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Partidas</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {lines.map((line, index) => (
              <div
                key={line.key}
                className="grid gap-3 md:grid-cols-[minmax(0,1.6fr)_7rem_8rem_auto] md:items-end"
              >
                <Field label={index === 0 ? "Producto" : `Producto ${index + 1}`}>
                  <CatalogSelect
                    required
                    value={line.productId}
                    onValueChange={(productId) => {
                      const product = activeProducts.find((item) => item.id === productId);
                      updateLine(line.key, {
                        productId,
                        unitPrice: product ? product.salePrice : line.unitPrice,
                        description: productId === CUSTOM_LINE ? line.description : "",
                      });
                    }}
                    options={productOptions}
                    aria-label={`Producto de la partida ${index + 1}`}
                  />
                </Field>
                <Field label="Cantidad">
                  <Input
                    value={line.quantity}
                    required
                    aria-label={`Cantidad de la partida ${index + 1}`}
                    onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                  />
                </Field>
                <Field label="Precio unitario">
                  <Input
                    value={line.unitPrice}
                    required={line.productId === CUSTOM_LINE}
                    placeholder={line.productId === CUSTOM_LINE ? undefined : "Hereda"}
                    aria-label={`Precio unitario de la partida ${index + 1}`}
                    onChange={(event) => updateLine(line.key, { unitPrice: event.target.value })}
                  />
                </Field>
                {lines.length > 1 ? (
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={`Quitar partida ${index + 1}`}
                    onClick={() => removeLine(line.key)}
                  >
                    Quitar
                  </Button>
                ) : (
                  <span className="hidden md:block" />
                )}
                {line.productId === CUSTOM_LINE ? (
                  <div className="md:col-span-4">
                    <Field label="Descripción">
                      <Input
                        value={line.description}
                        required
                        aria-label={`Descripción de la partida ${index + 1}`}
                        onChange={(event) => updateLine(line.key, { description: event.target.value })}
                      />
                    </Field>
                  </div>
                ) : null}
              </div>
            ))}
            <div>
              <Button type="button" variant="outline" onClick={addLine} disabled={lines.length >= MAX_ORDER_ITEMS}>
                Agregar partida
              </Button>
            </div>
          </CardContent>
        </Card>

        {status === "OPEN" ? (
          <Card>
            <CardHeader>
              <CardTitle>Entrega</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Field label="Nombre">
                <Input name="deliveryName" required maxLength={200} />
              </Field>
              <Field label="Teléfono">
                <Input name="deliveryPhone" maxLength={30} />
              </Field>
              <Field label="Calle">
                <Input name="line1" required maxLength={200} />
              </Field>
              <Field label="Colonia o referencia">
                <Input name="line2" maxLength={200} />
              </Field>
              <Field label="Ciudad">
                <Input name="city" required maxLength={100} />
              </Field>
              <Field label="Estado">
                <Input name="state" required maxLength={100} />
              </Field>
              <Field label="Código postal">
                <Input name="postalCode" maxLength={20} />
              </Field>
              <Field label="Notas de entrega">
                <Input name="addressNotes" maxLength={500} />
              </Field>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>Pago</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {status === "OPEN" ? (
              <Field label="Registrar pago ahora">
                <CatalogSelect
                  name="includePayment"
                  value={includePayment ? "yes" : "no"}
                  onValueChange={(value) => setIncludePayment(value === "yes")}
                  options={[
                    { value: "no", label: "No" },
                    { value: "yes", label: "Sí" },
                  ]}
                />
              </Field>
            ) : null}
            {status === "COMPLETED" || includePayment ? (
              <>
                <Field label="Método">
                  <CatalogSelect
                    name="paymentMethod"
                    required
                    defaultValue="CASH"
                    options={[...PAYMENT_METHOD_OPTIONS]}
                  />
                </Field>
                <Field label="Importe">
                  <Input name="amount" required />
                </Field>
                <Field label="Fecha de cobro">
                  <DateTimeInput name="paidAt" type="datetime-local" required defaultValue={localDateTimeValue()} />
                </Field>
                <Field label="Referencia">
                  <Input name="reference" maxLength={150} />
                </Field>
                <Field label="Notas">
                  <Input name="paymentNotes" maxLength={2000} />
                </Field>
              </>
            ) : null}
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Registrando…" : "Registrar venta"}
          </Button>
          <Button type="button" variant="outline" asChild>
            <Link href="/panel/orders">Cancelar</Link>
          </Button>
        </div>
      </form>
    </section>
  );
}
