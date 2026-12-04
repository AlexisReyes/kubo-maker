import { ProductionAdmin, type EligibleOrder, type ProductionOrderSummary } from "../../../components/production-admin";
import { apiGet, requireSession } from "../../../lib/session";

export default async function ProductionPage() {
  const session = await requireSession();
  const orders = await apiGet<{ orders: ProductionOrderSummary[] }>("/production/orders?limit=50");
  const eligible = await apiGet<{ orders: EligibleOrder[] }>("/production/eligible-orders");
  if (!orders || !eligible) {
    return <p className="banner error">No tienes permiso para consultar producción.</p>;
  }
  return (
    <section className="stack">
      <h1>Producción</h1>
      <ProductionAdmin
        orders={orders.orders}
        eligible={eligible.orders}
        canManage={session.permissions.includes("production.manage")}
      />
    </section>
  );
}
