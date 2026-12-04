import { ProductDetailAdmin, type ProductDetail } from "../../../../components/product-detail-admin";
import { apiGet, requireSession } from "../../../../lib/session";
import { PermissionAlert } from "../../../../components/permission-alert";

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const canRead = session.permissions.includes("catalog.read");
  const canManage = session.permissions.includes("catalog.manage");
  if (!canRead) {
    return <PermissionAlert message="No tienes permiso para consultar el catálogo." />;
  }
  const { id } = await params;
  const product = await apiGet<ProductDetail>(`/products/${id}`);
  if (!product) {
    return <PermissionAlert message="No se pudo cargar el producto." />;
  }
  return <ProductDetailAdmin product={product} canManage={canManage} />;
}
