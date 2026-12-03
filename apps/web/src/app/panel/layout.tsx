import Link from "next/link";
import { LogoutButton } from "../../components/logout-button";
import { requireSession } from "../../lib/session";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const canManageUsers = session.permissions.includes("users.manage");
  const canReadAudit = session.permissions.includes("audit.read");
  const canReadCatalog = session.permissions.includes("catalog.read");
  const canReadCustomers = session.permissions.includes("customers.read");
  const canReadInventory = session.permissions.includes("inventory.read");
  const canReadCosts = session.permissions.includes("costs.read");
  const canCalculate = session.permissions.includes("costs.calculate");

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Kubo Maker</p>
          <strong>{session.name}</strong>
          <span className="meta">{session.role.name}</span>
        </div>
        <nav>
          <Link href="/panel">Inicio</Link>
          {canReadCatalog ? <Link href="/panel/categories">Categorías</Link> : null}
          {canReadCatalog ? <Link href="/panel/products">Productos</Link> : null}
          {canReadCustomers ? <Link href="/panel/customers">Clientes</Link> : null}
          {canReadInventory ? <Link href="/panel/materials">Materiales</Link> : null}
          {canReadCosts ? <Link href="/panel/printers">Impresoras</Link> : null}
          {canReadCosts ? <Link href="/panel/costs">Costos</Link> : null}
          {canCalculate ? <Link href="/panel/costs/calculate">Calcular</Link> : null}
          {canManageUsers ? <Link href="/panel/users">Usuarios</Link> : null}
          {canReadAudit ? <Link href="/panel/audit">Auditoría</Link> : null}
          <LogoutButton />
        </nav>
      </header>
      <main className="content">{children}</main>
    </div>
  );
}
