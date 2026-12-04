import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requireSession } from "@/lib/session";

export default async function PanelPage() {
  const session = await requireSession();
  const canReadCatalog = session.permissions.includes("catalog.read");
  const canReadCustomers = session.permissions.includes("customers.read");
  const canReadInventory = session.permissions.includes("inventory.read");
  const canReadCosts = session.permissions.includes("costs.read");
  return (
    <section className="grid gap-4">
      <PageHeader title="Panel" description={`Sesión de ${session.email}.`} />
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          {canReadCatalog || canReadCustomers || canReadInventory || canReadCosts
            ? "Usa el menú para el catálogo, los clientes, el inventario y los costos disponibles para tu rol."
            : "Tu rol aún no tiene módulos comerciales asignados."}
        </CardContent>
      </Card>
    </section>
  );
}
