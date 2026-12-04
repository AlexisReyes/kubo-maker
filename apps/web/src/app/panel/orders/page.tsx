import { OrdersAdmin, type OrderSummary } from "../../../components/orders-admin";
import { apiGet, requireSession } from "../../../lib/session";

export default async function OrdersPage() {
  const session = await requireSession();
  const canRead = session.permissions.includes("orders.read");
  if (!canRead) {
    return <p className="banner error">No tienes permiso para consultar pedidos.</p>;
  }
  const payload = await apiGet<{ orders: OrderSummary[] }>("/orders?limit=100");
  if (!payload) {
    return <p className="banner error">No se pudieron cargar los pedidos.</p>;
  }
  return (
    <section className="stack">
      <h1>Pedidos</h1>
      <OrdersAdmin orders={payload.orders} />
    </section>
  );
}
