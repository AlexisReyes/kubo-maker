import { CostsAdmin } from "../../../components/costs-admin";
import { apiGet, requireSession } from "../../../lib/session";
import { PermissionAlert } from "../../../components/permission-alert";

type Named = { id: string; name: string; variants?: Array<{ id: string; name: string }> };

export default async function CostsPage() {
  const session = await requireSession();
  if (!session.permissions.includes("costs.read")) {
    return <PermissionAlert message="No tienes permiso para consultar los costos." />;
  }
  const [settings, margins, categories, products] = await Promise.all([
    apiGet<{ current: Parameters<typeof CostsAdmin>[0]["current"]; history: Parameters<typeof CostsAdmin>[0]["history"] }>(
      "/costs/settings",
    ),
    apiGet<{ margins: Parameters<typeof CostsAdmin>[0]["margins"] }>("/costs/margins"),
    apiGet<{ categories: Named[] }>("/categories?includeInactive=true"),
    apiGet<{ products: Named[] }>("/products?limit=100&includeInactive=true"),
  ]);
  if (!settings || !margins) return <PermissionAlert message="No tienes permiso para consultar los costos." />;
  return (
    <CostsAdmin
        current={settings.current}
        history={settings.history}
        margins={margins.margins}
        categories={categories?.categories ?? []}
        products={(products?.products ?? []).map((product) => ({ id: product.id, name: product.name }))}
        variants={(products?.products ?? []).flatMap((product) =>
          (product.variants ?? []).map((variant) => ({ id: variant.id, name: `${product.name} · ${variant.name}` })),
        )}
        canManage={session.permissions.includes("costs.manage")}
      />
  );
}
