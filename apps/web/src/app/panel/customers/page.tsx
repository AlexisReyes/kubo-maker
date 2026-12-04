import { CustomersAdmin, type ManagedCustomer } from "../../../components/customers-admin";
import { apiGet, requireSession } from "../../../lib/session";
import { PermissionAlert } from "../../../components/permission-alert";

export default async function CustomersPage() {
  const session = await requireSession();
  const canRead = session.permissions.includes("customers.read");
  const canManage = session.permissions.includes("customers.manage");
  if (!canRead) {
    return <PermissionAlert message="No tienes permiso para consultar clientes." />;
  }
  const payload = await apiGet<{ customers: ManagedCustomer[] }>("/customers?includeInactive=true&limit=100");
  if (!payload) {
    return <PermissionAlert message="No tienes permiso para consultar clientes." />;
  }
  return (
    <CustomersAdmin customers={payload.customers} canManage={canManage} />
  );
}
