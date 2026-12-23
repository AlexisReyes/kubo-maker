import {
  type ManagedCustomerOption,
  type ManagedProductOption,
} from "../../../../components/quotes-admin";
import { DirectOrderForm } from "../../../../components/direct-order-form";
import { apiGet, requireSession } from "../../../../lib/session";
import { PermissionAlert } from "../../../../components/permission-alert";

export default async function NewOrderPage() {
  const session = await requireSession();
  const canCreate =
    session.permissions.includes("quotes.manage") && session.permissions.includes("payments.manage");
  if (!canCreate) {
    return <PermissionAlert message="No tienes permiso para registrar una venta directa." />;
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
    <DirectOrderForm
      customers={customers.customers}
      products={products.products}
      canCreateCustomer={session.permissions.includes("customers.manage")}
    />
  );
}
