import {
  type ManagedCustomerOption,
  type ManagedProductOption,
} from "../../../../components/quotes-admin";
import { QuoteCreateForm } from "../../../../components/quote-create-form";
import { apiGet, requireSession } from "../../../../lib/session";
import { PermissionAlert } from "../../../../components/permission-alert";

export default async function NewQuotePage() {
  const session = await requireSession();
  if (!session.permissions.includes("quotes.manage")) {
    return <PermissionAlert message="No tienes permiso para crear cotizaciones." />;
  }
  const [customers, products] = await Promise.all([
    apiGet<{ customers: ManagedCustomerOption[] }>("/customers?limit=100"),
    apiGet<{ products: ManagedProductOption[] }>("/products?limit=100"),
  ]);
  if (!customers) {
    return <PermissionAlert message="No se pudieron cargar los clientes." />;
  }
  if (!products) {
    return <PermissionAlert message="No se pudieron cargar los productos." />;
  }
  return (
    <QuoteCreateForm
      customers={customers.customers}
      products={products.products}
      canDiscount={session.permissions.includes("discounts.apply")}
      canCreateCustomer={session.permissions.includes("customers.manage")}
    />
  );
}
