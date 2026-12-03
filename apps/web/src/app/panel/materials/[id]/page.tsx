import { MaterialDetailAdmin, type MaterialDetail } from "../../../../components/material-detail-admin";
import { apiGet, requireSession } from "../../../../lib/session";

export default async function MaterialPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!session.permissions.includes("inventory.read")) {
    return <p className="banner error">No tienes permiso para consultar el inventario.</p>;
  }
  const { id } = await params;
  const material = await apiGet<MaterialDetail>(`/materials/${id}`);
  if (!material) return <p className="banner error">No tienes permiso para consultar este material.</p>;
  return (
    <section className="stack">
      <h1>{material.name}</h1>
      <MaterialDetailAdmin material={material} canManage={session.permissions.includes("inventory.manage")} />
    </section>
  );
}
