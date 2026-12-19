import { FinishedAdmin, type FinishedMovement, type FinishedPosition } from "../../../components/finished-admin";
import { type ReceiptProduct } from "../../../components/finished-receipt-dialog";
import { PermissionAlert } from "../../../components/permission-alert";
import { apiGet, requireSession } from "../../../lib/session";

export default async function FinishedPage() {
  const session = await requireSession();
  if (!session.permissions.includes("finished_inventory.read")) {
    return <PermissionAlert message="No tienes permiso para consultar productos terminados." />;
  }
  const canReceive = session.permissions.includes("finished_inventory.manage");
  const [positions, movements, products] = await Promise.all([
    apiGet<{ positions: FinishedPosition[] }>("/finished-inventory"),
    apiGet<{ movements: FinishedMovement[] }>("/finished-inventory/movements?limit=50"),
    canReceive ? apiGet<{ products: ReceiptProduct[] }>("/products?productType=STANDARD&limit=100") : Promise.resolve(null),
  ]);
  if (!positions || !movements) {
    return <PermissionAlert message="No se pudo cargar el inventario terminado." />;
  }
  return (
    <FinishedAdmin
      positions={positions.positions}
      movements={movements.movements}
      products={products?.products ?? []}
      canReceive={canReceive}
    />
  );
}
