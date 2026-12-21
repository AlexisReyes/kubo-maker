import { CostCalculator } from "../../../../components/cost-calculator";
import { apiGet, requireSession } from "../../../../lib/session";
import { PermissionAlert } from "../../../../components/permission-alert";

type Named = { id: string; name: string; productType?: string; variants?: Array<{ id: string; name: string }> };

export default async function CalculatePage() {
  const session = await requireSession();
  if (!session.permissions.includes("costs.calculate")) {
    return <PermissionAlert message="No tienes permiso para calcular precios." />;
  }
  const [products, materials, printers] = await Promise.all([
    apiGet<{ products: Named[] }>("/products?limit=100"),
    apiGet<{ materials: Named[] }>("/materials"),
    apiGet<{ printers: Named[] }>("/costs/printers"),
  ]);
  return (
    <CostCalculator
      products={(products?.products ?? []).map((product) => ({
        id: product.id,
        name: product.name,
        productType: product.productType ?? "",
      }))}
      variants={(products?.products ?? []).flatMap((product) =>
        (product.variants ?? []).map((variant) => ({ id: variant.id, productId: product.id, name: variant.name })),
      )}
      materials={(materials?.materials ?? []).map((material) => ({ id: material.id, name: material.name }))}
      printers={(printers?.printers ?? []).map((printer) => ({ id: printer.id, name: printer.name }))}
      canSaveProfile
      canUpdatePrice={session.permissions.includes("catalog.manage")}
    />
  );
}
