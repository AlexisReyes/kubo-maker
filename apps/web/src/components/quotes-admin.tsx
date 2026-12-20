"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CatalogSelect } from "@/components/catalog-select";
import { DateTimeInput } from "@/components/date-time-input";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

export type QuoteSummary = {
  id: string;
  folio: string;
  customerId: string;
  customerName?: string;
  status: string;
  total: string;
  validUntil: string | null;
  createdAt: string;
};

export type ManagedCustomerOption = {
  id: string;
  name: string;
  isActive: boolean;
};

export type ManagedProductOption = {
  id: string;
  name: string;
  sku: string;
  salePrice: string;
  isActive: boolean;
};

export function QuotesAdmin({
  quotes,
  customers,
  products,
  canManage,
  canDiscount,
}: {
  quotes: QuoteSummary[];
  customers: ManagedCustomerOption[];
  products: ManagedProductOption[];
  canManage: boolean;
  canDiscount: boolean;
}) {
  const router = useRouter();

  async function createQuote(form: FormData) {
    if (!canManage) return false;
    const productId = String(form.get("productId") || "");
    const product = products.find((item) => item.id === productId);
    if (!product) {
      toast.error("Selecciona un producto.");
      return false;
    }
    const quantity = String(form.get("quantity") || "1");
    const unitPrice = String(form.get("unitPrice") || product.salePrice);
    const discountType = String(form.get("discountType") || "");
    const discountValue = String(form.get("discountValue") || "");
    const result = await mutate("/api/v1/quotes", "POST", {
      customerId: form.get("customerId"),
      notes: form.get("notes") || null,
      validUntil: form.get("validUntil") || null,
      discount:
        canDiscount && discountType
          ? { type: discountType, value: discountValue, reason: form.get("discountReason") || null }
          : { type: null, value: null },
      items: [
        {
          productId: product.id,
          description: product.name,
          quantity,
          unitPrice,
          isCustom: false,
          discount: { type: null, value: null },
        },
      ],
    });
    if (!notifyResult(result, "Cotización creada.")) return false;
    const created = result.payload as { id: string };
    router.push(`/panel/quotes/${created.id}`);
    router.refresh();
    return true;
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Cotizaciones"
        actions={
          canManage ? (
            <FormDialog
              triggerLabel="Nueva cotización"
              title="Nueva cotización"
              submitLabel="Crear borrador"
              pendingLabel="Creando…"
              onSubmit={createQuote}
            >
              <Field label="Cliente">
                <CatalogSelect
                  name="customerId"
                  required
                  defaultValue=""
                  options={[
                    { value: "", label: "Selecciona…" },
                    ...customers
                      .filter((customer) => customer.isActive)
                      .map((customer) => ({ value: customer.id, label: customer.name })),
                  ]}
                />
              </Field>
              <Field label="Producto">
                <CatalogSelect
                  name="productId"
                  required
                  defaultValue=""
                  options={[
                    { value: "", label: "Selecciona…" },
                    ...products
                      .filter((product) => product.isActive)
                      .map((product) => ({
                        value: product.id,
                        label: `${product.name} (${product.sku}) — $${product.salePrice}`,
                      })),
                  ]}
                />
              </Field>
              <Field label="Cantidad">
                <Input name="quantity" defaultValue="1" required />
              </Field>
              <Field label="Precio unitario">
                <Input name="unitPrice" placeholder="Hereda del producto si lo dejas vacío" />
              </Field>
              <Field label="Vigencia">
                <DateTimeInput name="validUntil" type="date" />
              </Field>
              {canDiscount ? (
                <>
                  <Field label="Descuento del documento">
                    <CatalogSelect
                      name="discountType"
                      defaultValue=""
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
            </FormDialog>
          ) : null
        }
      />

      {quotes.length === 0 ? (
        <EmptyState message="No hay cotizaciones todavía." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {quotes.map((quote) => (
                  <TableRow key={quote.id}>
                    <TableCell>
                      <Link href={`/panel/quotes/${quote.id}`} className="font-medium hover:underline">
                        {quote.folio}
                      </Link>
                    </TableCell>
                    <TableCell>{quote.customerName ?? quote.customerId}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{quote.status}</Badge>
                    </TableCell>
                    <TableCell>${quote.total}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
