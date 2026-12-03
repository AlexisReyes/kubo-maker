import { CustomersAdmin, type ManagedCustomer } from "../../../components/customers-admin";
import { apiGet, requireSession } from "../../../lib/session";

export default async function CustomersPage() {
  const session = await requireSession();
  const canRead = session.permissions.includes("customers.read");
  const canManage = session.permissions.includes("customers.manage");
  if (!canRead) {
    return <p className="banner error">No tienes permiso para consultar clientes.</p>;
  }
  const payload = await apiGet<{ customers: ManagedCustomer[] }>("/customers?includeInactive=true&limit=100");
  if (!payload) {
    return <p className="banner error">No tienes permiso para consultar clientes.</p>;
  }
  return (
    <section className="stack">
      <h1>Clientes</h1>
      <CustomersAdmin customers={payload.customers} canManage={canManage} />
    </section>
  );
}
