import {
  CustomerDetailAdmin,
  type CustomerHistory,
} from "../../../../components/customer-detail-admin";
import type { ManagedCustomer } from "../../../../components/customers-admin";
import { apiGet, requireSession } from "../../../../lib/session";

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const canRead = session.permissions.includes("customers.read");
  const canManage = session.permissions.includes("customers.manage");
  if (!canRead) {
    return <p className="banner error">No tienes permiso para consultar clientes.</p>;
  }
  const { id } = await params;
  const customer = await apiGet<ManagedCustomer>(`/customers/${id}`);
  const history = await apiGet<CustomerHistory>(`/customers/${id}/history`);
  if (!customer || !history) {
    return <p className="banner error">No se pudo cargar el cliente.</p>;
  }
  return (
    <section className="stack">
      <h1>Cliente</h1>
      <CustomerDetailAdmin customer={customer} history={history} canManage={canManage} />
    </section>
  );
}
