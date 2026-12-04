import { OrderDetailAdmin, type OrderDetail } from "../../../../components/order-detail-admin";
import { apiGet, requireSession } from "../../../../lib/session";
import { PermissionAlert } from "../../../../components/permission-alert";

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const canRead = session.permissions.includes("orders.read");
  const canPay = session.permissions.includes("payments.manage");
  if (!canRead) {
    return <PermissionAlert message="No tienes permiso para consultar pedidos." />;
  }
  const { id } = await params;
  const order = await apiGet<OrderDetail>(`/orders/${id}`);
  if (!order) {
    return <PermissionAlert message="No se pudo cargar el pedido." />;
  }
  return <OrderDetailAdmin order={order} canPay={canPay} />;
}
