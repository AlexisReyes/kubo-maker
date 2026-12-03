import { requireSession } from "../../lib/session";

export default async function PanelPage() {
  const session = await requireSession();
  const canReadCatalog = session.permissions.includes("catalog.read");
  const canReadCustomers = session.permissions.includes("customers.read");
  const canReadInventory = session.permissions.includes("inventory.read");
  const canReadCosts = session.permissions.includes("costs.read");
  return (
    <section className="stack">
      <h1>Panel</h1>
      <p>Sesión de {session.email}.</p>
      <p>
        {canReadCatalog || canReadCustomers || canReadInventory || canReadCosts
          ? "Usa el menú para el catálogo, los clientes, el inventario y los costos disponibles para tu rol."
          : "Tu rol aún no tiene módulos comerciales asignados."}
      </p>
    </section>
  );
}
