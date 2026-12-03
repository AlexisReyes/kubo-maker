import { MaterialsAdmin, type MaterialRow } from "../../../components/materials-admin";
import { apiGet, requireSession } from "../../../lib/session";

export default async function MaterialsPage() {
  const session = await requireSession();
  if (!session.permissions.includes("inventory.read")) {
    return <p className="banner error">No tienes permiso para consultar el inventario.</p>;
  }
  const payload = await apiGet<{ materials: MaterialRow[] }>("/materials?includeInactive=true");
  if (!payload) return <p className="banner error">No tienes permiso para consultar materiales.</p>;
  return (
    <section className="stack">
      <h1>Materiales</h1>
      <MaterialsAdmin materials={payload.materials} canManage={session.permissions.includes("inventory.manage")} />
    </section>
  );
}
