import { CategoriesAdmin, type ManagedCategory } from "../../../components/categories-admin";
import { apiGet, requireSession } from "../../../lib/session";
import { PermissionAlert } from "../../../components/permission-alert";

export default async function CategoriesPage() {
  const session = await requireSession();
  const canRead = session.permissions.includes("catalog.read");
  const canManage = session.permissions.includes("catalog.manage");
  if (!canRead) {
    return <PermissionAlert message="No tienes permiso para consultar el catálogo." />;
  }
  const payload = await apiGet<{ categories: ManagedCategory[] }>("/categories?includeInactive=true");
  if (!payload) {
    return <PermissionAlert message="No tienes permiso para consultar categorías." />;
  }
  return (
    <CategoriesAdmin categories={payload.categories} canManage={canManage} />
  );
}
