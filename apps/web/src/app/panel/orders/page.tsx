import { OrdersAdmin, type OrderSummary } from "../../../components/orders-admin";
import { apiGet, requireSession } from "../../../lib/session";
import { PermissionAlert } from "../../../components/permission-alert";

export default async function OrdersPage() {
  const session = await requireSession();
  const canRead = session.permissions.includes("orders.read");
  if (!canRead) {
    return <PermissionAlert message="No tienes permiso para consultar pedidos." />;
  }
  const payload = await apiGet<{ orders: OrderSummary[] }>("/orders?limit=100");
  if (!payload) {
    return <PermissionAlert message="No se pudieron cargar los pedidos." />;
  }
  const canCreate =
    session.permissions.includes("quotes.manage") && session.permissions.includes("payments.manage");
  return <OrdersAdmin orders={payload.orders} canCreate={canCreate} />;
}
