import { type ManagedCategory } from "../../../components/categories-admin";
import { ProductsAdmin, type ManagedProduct } from "../../../components/products-admin";
import { apiGet, requireSession } from "../../../lib/session";
import { PermissionAlert } from "../../../components/permission-alert";

export default async function ProductsPage() {
  const session = await requireSession();
  const canRead = session.permissions.includes("catalog.read");
  const canManage = session.permissions.includes("catalog.manage");
  if (!canRead) {
    return <PermissionAlert message="No tienes permiso para consultar el catálogo." />;
  }
  const products = await apiGet<{ products: ManagedProduct[] }>("/products?includeInactive=true&limit=100");
  const categories = await apiGet<{ categories: ManagedCategory[] }>("/categories?includeInactive=true");
  if (!products || !categories) {
    return <PermissionAlert message="No tienes permiso para consultar productos." />;
  }
  return (
    <ProductsAdmin products={products.products} categories={categories.categories} canManage={canManage} />
  );
}
