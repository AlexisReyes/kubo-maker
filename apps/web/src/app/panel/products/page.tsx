import { type ManagedCategory } from "../../../components/categories-admin";
import { type FinishedPosition } from "../../../components/finished-admin";
import { ProductsAdmin, type ManagedProduct } from "../../../components/products-admin";
import { apiGet, requireSession } from "../../../lib/session";
import { PermissionAlert } from "../../../components/permission-alert";

const QUANTITY_SCALE = 10_000;

function freeStockByProduct(positions: FinishedPosition[]): Record<string, string> {
  const totals = new Map<string, number>();
  for (const position of positions) {
    if (position.scope !== "free" || !position.productId) continue;
    const current = totals.get(position.productId) ?? 0;
    totals.set(position.productId, current + Math.round(Number(position.onHand) * QUANTITY_SCALE));
  }
  return Object.fromEntries(
    [...totals.entries()].map(([productId, units]) => [productId, (units / QUANTITY_SCALE).toFixed(4)]),
  );
}

export default async function ProductsPage() {
  const session = await requireSession();
  const canRead = session.permissions.includes("catalog.read");
  const canManage = session.permissions.includes("catalog.manage");
  const canReadStock = session.permissions.includes("finished_inventory.read");
  const canReceive = session.permissions.includes("finished_inventory.manage");
  if (!canRead) {
    return <PermissionAlert message="No tienes permiso para consultar el catálogo." />;
  }
  const [products, categories, finished] = await Promise.all([
    apiGet<{ products: ManagedProduct[] }>("/products?includeInactive=true&limit=100"),
    apiGet<{ categories: ManagedCategory[] }>("/categories?includeInactive=true"),
    canReadStock ? apiGet<{ positions: FinishedPosition[] }>("/finished-inventory") : Promise.resolve(null),
  ]);
  if (!products || !categories) {
    return <PermissionAlert message="No tienes permiso para consultar productos." />;
  }
  return (
    <ProductsAdmin
      products={products.products}
      categories={categories.categories}
      canManage={canManage}
      canReceive={canReceive}
      stockByProductId={finished ? freeStockByProduct(finished.positions) : canReadStock ? {} : null}
    />
  );
}
