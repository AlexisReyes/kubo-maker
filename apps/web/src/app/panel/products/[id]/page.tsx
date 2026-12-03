import { ProductDetailAdmin, type ProductDetail } from "../../../../components/product-detail-admin";
import { apiGet, requireSession } from "../../../../lib/session";

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const canRead = session.permissions.includes("catalog.read");
  const canManage = session.permissions.includes("catalog.manage");
  if (!canRead) {
    return <p className="banner error">No tienes permiso para consultar el catálogo.</p>;
  }
  const { id } = await params;
  const product = await apiGet<ProductDetail>(`/products/${id}`);
  if (!product) {
    return <p className="banner error">No se pudo cargar el producto.</p>;
  }
  return (
    <section className="stack">
      <h1>Producto</h1>
      <ProductDetailAdmin product={product} canManage={canManage} />
    </section>
  );
}
