import { type ManagedCategory } from "../../../components/categories-admin";
import { ProductsAdmin, type ManagedProduct } from "../../../components/products-admin";
import { apiGet, requireSession } from "../../../lib/session";

export default async function ProductsPage() {
  const session = await requireSession();
  const canRead = session.permissions.includes("catalog.read");
  const canManage = session.permissions.includes("catalog.manage");
  if (!canRead) {
    return <p className="banner error">No tienes permiso para consultar el catálogo.</p>;
  }
  const products = await apiGet<{ products: ManagedProduct[] }>("/products?includeInactive=true&limit=100");
  const categories = await apiGet<{ categories: ManagedCategory[] }>("/categories?includeInactive=true");
  if (!products || !categories) {
    return <p className="banner error">No tienes permiso para consultar productos.</p>;
  }
  return (
    <section className="stack">
      <h1>Productos</h1>
      <ProductsAdmin products={products.products} categories={categories.categories} canManage={canManage} />
    </section>
  );
}
