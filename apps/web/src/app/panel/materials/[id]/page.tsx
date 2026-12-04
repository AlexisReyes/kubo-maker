import { MaterialDetailAdmin, type MaterialDetail } from "../../../../components/material-detail-admin";
import { apiGet, requireSession } from "../../../../lib/session";
import { PermissionAlert } from "../../../../components/permission-alert";

export default async function MaterialPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!session.permissions.includes("inventory.read")) {
    return <PermissionAlert message="No tienes permiso para consultar el inventario." />;
  }
  const { id } = await params;
  const material = await apiGet<MaterialDetail>(`/materials/${id}`);
  if (!material) return <PermissionAlert message="No tienes permiso para consultar este material." />;
  return (
    <MaterialDetailAdmin material={material} canManage={session.permissions.includes("inventory.manage")} />
  );
}
