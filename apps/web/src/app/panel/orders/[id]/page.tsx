import { OrderDetailAdmin, type OrderDetail } from "../../../../components/order-detail-admin";
import { apiGet, requireSession } from "../../../../lib/session";

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const canRead = session.permissions.includes("orders.read");
  const canPay = session.permissions.includes("payments.manage");
  if (!canRead) {
    return <p className="banner error">No tienes permiso para consultar pedidos.</p>;
  }
  const { id } = await params;
  const order = await apiGet<OrderDetail>(`/orders/${id}`);
  if (!order) {
    return <p className="banner error">No se pudo cargar el pedido.</p>;
  }
  return (
    <section className="stack">
      <h1>Pedido</h1>
      <OrderDetailAdmin order={order} canPay={canPay} />
    </section>
  );
}
