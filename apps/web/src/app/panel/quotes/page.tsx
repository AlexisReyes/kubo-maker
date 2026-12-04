import {
  QuotesAdmin,
  type ManagedCustomerOption,
  type ManagedProductOption,
  type QuoteSummary,
} from "../../../components/quotes-admin";
import { apiGet, requireSession } from "../../../lib/session";

export default async function QuotesPage() {
  const session = await requireSession();
  const canRead = session.permissions.includes("quotes.read");
  const canManage = session.permissions.includes("quotes.manage");
  const canDiscount = session.permissions.includes("discounts.apply");
  if (!canRead) {
    return <p className="banner error">No tienes permiso para consultar cotizaciones.</p>;
  }
  const quotes = await apiGet<{ quotes: QuoteSummary[] }>("/quotes?limit=100");
  const customers = await apiGet<{ customers: ManagedCustomerOption[] }>("/customers?limit=100");
  const products = await apiGet<{ products: ManagedProductOption[] }>("/products?limit=100");
  if (!quotes) {
    return <p className="banner error">No se pudieron cargar las cotizaciones.</p>;
  }
  return (
    <section className="stack">
      <h1>Cotizaciones</h1>
      <QuotesAdmin
        quotes={quotes.quotes}
        customers={customers?.customers ?? []}
        products={products?.products ?? []}
        canManage={canManage}
        canDiscount={canDiscount}
      />
    </section>
  );
}
