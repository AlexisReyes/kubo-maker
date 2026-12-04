import { MaterialsAdmin, type MaterialRow } from "../../../components/materials-admin";
import { apiGet, requireSession } from "../../../lib/session";
import { PermissionAlert } from "../../../components/permission-alert";

export default async function MaterialsPage() {
  const session = await requireSession();
  if (!session.permissions.includes("inventory.read")) {
    return <PermissionAlert message="No tienes permiso para consultar el inventario." />;
  }
  const payload = await apiGet<{ materials: MaterialRow[] }>("/materials?includeInactive=true");
  if (!payload) return <PermissionAlert message="No tienes permiso para consultar materiales." />;
  return (
    <MaterialsAdmin materials={payload.materials} canManage={session.permissions.includes("inventory.manage")} />
  );
}
