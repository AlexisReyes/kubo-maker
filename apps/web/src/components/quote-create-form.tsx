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
import type { ManagedCustomerOption, ManagedProductOption } from "@/components/quotes-admin";

const MAX_QUOTE_ITEMS = 50;

type QuoteLine = {
  key: string;
  productId: string;
  quantity: string;
  unitPrice: string;
};

function emptyLine(key: string): QuoteLine {
  return { key, productId: "", quantity: "1", unitPrice: "" };
}

export function QuoteCreateForm({
  customers: initialCustomers,
  products,
  canDiscount,
  canCreateCustomer,
}: {
  customers: ManagedCustomerOption[];
  products: ManagedProductOption[];
  canDiscount: boolean;
  canCreateCustomer: boolean;
}) {
  const router = useRouter();
  const rowKey = useRef(1);
  const [pending, setPending] = useState(false);
  const [customers, setCustomers] = useState(initialCustomers);
  const [customerId, setCustomerId] = useState("");
  const [lines, setLines] = useState<QuoteLine[]>([emptyLine("line-0")]);
  const [discountType, setDiscountType] = useState("");
  const activeCustomers = customers.filter((customer) => customer.isActive);
  const activeProducts = products.filter((product) => product.isActive);
  const productOptions = [
    { value: "", label: "Selecciona…" },
    ...activeProducts.map((product) => ({
      value: product.id,
      label: `${product.name} (${product.sku}) — $${product.salePrice}`,
    })),
  ];

  function updateLine(key: string, patch: Partial<QuoteLine>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function addLine() {
    if (lines.length >= MAX_QUOTE_ITEMS) {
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

  async function createQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customerId) {
      toast.error("Selecciona un cliente.");
      return;
    }
    const items = [];
    for (const line of lines) {
      const product = activeProducts.find((item) => item.id === line.productId);
      if (!product) {
        toast.error("Selecciona un producto en cada partida.");
        return;
      }
      const quantity = line.quantity.trim() || "1";
      items.push({
        productId: product.id,
        description: product.name,
        quantity,
        unitPrice: line.unitPrice.trim() || product.salePrice,
        isCustom: false,
        discount: { type: null, value: null },
      });
    }
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      const result = await mutate<{ id: string }>("/api/v1/quotes", "POST", {
        customerId,
        notes: form.get("notes") || null,
        validUntil: form.get("validUntil") || null,
        discount:
          canDiscount && discountType
            ? {
                type: discountType,
                value: String(form.get("discountValue") || ""),
                reason: form.get("discountReason") || null,
              }
            : { type: null, value: null },
        items,
      });
      if (!notifyResult(result, "Cotización creada.")) return;
      const created = result.payload;
      if (!created) return;
      router.push(`/panel/quotes/${created.id}`);
      router.refresh();
    } catch {
      toast.error("No se pudo crear la cotización.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Nueva cotización"
        description="Captura el cliente, las partidas y las condiciones del borrador."
        actions={
          <Button type="button" variant="outline" asChild>
            <Link href="/panel/quotes">Cancelar</Link>
          </Button>
        }
      />

      <form
        className="grid gap-4"
        onSubmit={(event) => {
          if (event.target !== event.currentTarget) return;
          void createQuote(event);
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle>Datos de la cotización</CardTitle>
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
            <Field label="Vigencia">
              <DateTimeInput name="validUntil" type="date" />
            </Field>
            {canDiscount ? (
              <>
                <Field label="Descuento del documento">
                  <CatalogSelect
                    name="discountType"
                    value={discountType}
                    onValueChange={setDiscountType}
                    options={[
                      { value: "", label: "Sin descuento" },
                      { value: "PERCENT", label: "Porcentaje" },
                      { value: "FIXED", label: "Importe fijo" },
                    ]}
                  />
                </Field>
                <Field label="Valor del descuento">
                  <Input name="discountValue" />
                </Field>
                <Field label="Motivo">
                  <Input name="discountReason" maxLength={500} />
                </Field>
              </>
            ) : null}
            <Field label="Notas">
              <Input name="notes" maxLength={5000} />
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
                    onValueChange={(productId) => updateLine(line.key, { productId })}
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
                    placeholder="Hereda"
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
              </div>
            ))}
            <div>
              <Button type="button" variant="outline" onClick={addLine} disabled={lines.length >= MAX_QUOTE_ITEMS}>
                Agregar producto
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Creando…" : "Crear borrador"}
          </Button>
          <Button type="button" variant="outline" asChild>
            <Link href="/panel/quotes">Cancelar</Link>
          </Button>
        </div>
      </form>
    </section>
  );
}
