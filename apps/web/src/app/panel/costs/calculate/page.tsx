import { CostCalculator } from "../../../../components/cost-calculator";
import { apiGet, requireSession } from "../../../../lib/session";

type Named = { id: string; name: string; variants?: Array<{ id: string; name: string }> };

export default async function CalculatePage() {
  const session = await requireSession();
  if (!session.permissions.includes("costs.calculate")) {
    return <p className="banner error">No tienes permiso para calcular precios.</p>;
  }
  const [products, materials, printers] = await Promise.all([
    apiGet<{ products: Named[] }>("/products?limit=100"),
    apiGet<{ materials: Named[] }>("/materials"),
    apiGet<{ printers: Named[] }>("/costs/printers"),
  ]);
  return (
    <section className="stack">
      <h1>Calcular precio</h1>
      <p className="meta">
        El cálculo usa el FIFO y la tarifa vigente. Guardar el precio sugerido no cambia el precio de venta.
      </p>
      <CostCalculator
        products={(products?.products ?? []).map((product) => ({ id: product.id, name: product.name }))}
        variants={(products?.products ?? []).flatMap((product) =>
          (product.variants ?? []).map((variant) => ({ id: variant.id, productId: product.id, name: variant.name })),
        )}
        materials={(materials?.materials ?? []).map((material) => ({ id: material.id, name: material.name }))}
        printers={(printers?.printers ?? []).map((printer) => ({ id: printer.id, name: printer.name }))}
        canSaveProfile
      />
    </section>
  );
}
