import { requireSession } from "../../lib/session";

export default async function PanelPage() {
  const session = await requireSession();
  const canReadCatalog = session.permissions.includes("catalog.read");
  const canReadCustomers = session.permissions.includes("customers.read");
  return (
    <section className="stack">
      <h1>Panel</h1>
      <p>Sesión de {session.email}.</p>
      <p>
        {canReadCatalog || canReadCustomers
          ? "Usa el menú para administrar el catálogo y los clientes disponibles para tu rol."
          : "Tu rol aún no tiene módulos comerciales asignados."}
      </p>
    </section>
  );
}
