"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mutate } from "../lib/api";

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
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function createQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const form = new FormData(event.currentTarget);
    const productId = String(form.get("productId") || "");
    const product = products.find((item) => item.id === productId);
    if (!product) {
      setError("Selecciona un producto.");
      return;
    }
    const quantity = String(form.get("quantity") || "1");
    const unitPrice = String(form.get("unitPrice") || product.salePrice);
    const discountType = String(form.get("discountType") || "");
    const discountValue = String(form.get("discountValue") || "");
    setPending(true);
    setError(null);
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
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const created = result.payload as { id: string };
    router.push(`/panel/quotes/${created.id}`);
    router.refresh();
  }

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      {canManage ? (
        <form className="form grid" onSubmit={createQuote}>
          <h2>Nueva cotización</h2>
          <label>
            Cliente
            <select name="customerId" required>
              <option value="">Selecciona…</option>
              {customers
                .filter((customer) => customer.isActive)
                .map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Producto
            <select name="productId" required>
              <option value="">Selecciona…</option>
              {products
                .filter((product) => product.isActive)
                .map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} ({product.sku}) — ${product.salePrice}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Cantidad
            <input name="quantity" defaultValue="1" required />
          </label>
          <label>
            Precio unitario
            <input name="unitPrice" placeholder="Hereda del producto si lo dejas y eliges otro" />
          </label>
          <label>
            Vigencia
            <input name="validUntil" type="date" />
          </label>
          {canDiscount ? (
            <>
              <label>
                Descuento del documento
                <select name="discountType" defaultValue="">
                  <option value="">Sin descuento</option>
                  <option value="PERCENT">Porcentaje</option>
                  <option value="FIXED">Importe fijo</option>
                </select>
              </label>
              <label>
                Valor del descuento
                <input name="discountValue" />
              </label>
              <label>
                Motivo
                <input name="discountReason" maxLength={500} />
              </label>
            </>
          ) : null}
          <label>
            Notas
            <input name="notes" maxLength={5000} />
          </label>
          <button type="submit" disabled={pending}>
            {pending ? "Creando…" : "Crear borrador"}
          </button>
        </form>
      ) : null}

      <ul className="list">
        {quotes.map((quote) => (
          <li key={quote.id}>
            <Link href={`/panel/quotes/${quote.id}`}>
              {quote.folio} — {quote.customerName ?? quote.customerId} — {quote.status} — $
              {quote.total}
            </Link>
          </li>
        ))}
      </ul>
      {quotes.length === 0 ? <p className="empty">No hay cotizaciones todavía.</p> : null}
    </section>
  );
}
