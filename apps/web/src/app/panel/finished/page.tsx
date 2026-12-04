import { FinishedAdmin, type FinishedMovement, type FinishedPosition } from "../../../components/finished-admin";
import { PermissionAlert } from "../../../components/permission-alert";
import { apiGet, requireSession } from "../../../lib/session";

export default async function FinishedPage() {
  const session = await requireSession();
  if (!session.permissions.includes("finished_inventory.read")) {
    return <PermissionAlert message="No tienes permiso para consultar productos terminados." />;
  }
  const positions = await apiGet<{ positions: FinishedPosition[] }>("/finished-inventory");
  const movements = await apiGet<{ movements: FinishedMovement[] }>("/finished-inventory/movements?limit=50");
  if (!positions || !movements) {
    return <PermissionAlert message="No se pudo cargar el inventario terminado." />;
  }
  return <FinishedAdmin positions={positions.positions} movements={movements.movements} />;
}
