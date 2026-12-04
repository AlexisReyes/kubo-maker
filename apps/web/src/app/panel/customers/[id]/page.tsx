import {
  CustomerDetailAdmin,
  type CustomerHistory,
} from "../../../../components/customer-detail-admin";
import type { ManagedCustomer } from "../../../../components/customers-admin";
import { apiGet, requireSession } from "../../../../lib/session";
import { PermissionAlert } from "../../../../components/permission-alert";

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const canRead = session.permissions.includes("customers.read");
  const canManage = session.permissions.includes("customers.manage");
  if (!canRead) {
    return <PermissionAlert message="No tienes permiso para consultar clientes." />;
  }
  const { id } = await params;
  const customer = await apiGet<ManagedCustomer>(`/customers/${id}`);
  const history = await apiGet<CustomerHistory>(`/customers/${id}/history`);
  if (!customer || !history) {
    return <PermissionAlert message="No se pudo cargar el cliente." />;
  }
  return <CustomerDetailAdmin customer={customer} history={history} canManage={canManage} />;
}
