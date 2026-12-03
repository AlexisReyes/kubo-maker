import { PrintersAdmin, type PrinterRow } from "../../../components/printers-admin";
import { apiGet, requireSession } from "../../../lib/session";

export default async function PrintersPage() {
  const session = await requireSession();
  if (!session.permissions.includes("costs.read")) {
    return <p className="banner error">No tienes permiso para consultar los costos.</p>;
  }
  const payload = await apiGet<{ printers: PrinterRow[] }>("/costs/printers?includeInactive=true");
  if (!payload) return <p className="banner error">No tienes permiso para consultar impresoras.</p>;
  return (
    <section className="stack">
      <h1>Impresoras</h1>
      <PrintersAdmin printers={payload.printers} canManage={session.permissions.includes("costs.manage")} />
    </section>
  );
}
