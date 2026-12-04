import { DeliveriesAdmin, type DeliveryRow, type ReadyOrder } from "../../../components/deliveries-admin";
import { PermissionAlert } from "../../../components/permission-alert";
import { apiGet, requireSession } from "../../../lib/session";

export default async function DeliveriesPage() {
  const session = await requireSession();
  if (!session.permissions.includes("deliveries.read")) {
    return <PermissionAlert message="No tienes permiso para consultar entregas." />;
  }
  const ready = await apiGet<{ orders: ReadyOrder[] }>("/deliveries/ready?limit=50");
  const history = await apiGet<{ deliveries: DeliveryRow[] }>("/deliveries?limit=50");
  if (!ready || !history) {
    return <PermissionAlert message="No se pudieron cargar las entregas." />;
  }
  return (
    <DeliveriesAdmin
      ready={ready.orders}
      deliveries={history.deliveries}
      canManage={session.permissions.includes("deliveries.manage")}
    />
  );
}
