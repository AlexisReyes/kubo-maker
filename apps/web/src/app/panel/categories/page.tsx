import { CategoriesAdmin, type ManagedCategory } from "../../../components/categories-admin";
import { apiGet, requireSession } from "../../../lib/session";

export default async function CategoriesPage() {
  const session = await requireSession();
  const canRead = session.permissions.includes("catalog.read");
  const canManage = session.permissions.includes("catalog.manage");
  if (!canRead) {
    return <p className="banner error">No tienes permiso para consultar el catálogo.</p>;
  }
  const payload = await apiGet<{ categories: ManagedCategory[] }>("/categories?includeInactive=true");
  if (!payload) {
    return <p className="banner error">No tienes permiso para consultar categorías.</p>;
  }
  return (
    <section className="stack">
      <h1>Categorías</h1>
      <CategoriesAdmin categories={payload.categories} canManage={canManage} />
    </section>
  );
}
