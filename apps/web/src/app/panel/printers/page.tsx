import { PrintersAdmin, type PrinterRow } from "../../../components/printers-admin";
import { apiGet, requireSession } from "../../../lib/session";
import { PermissionAlert } from "../../../components/permission-alert";

export default async function PrintersPage() {
  const session = await requireSession();
  if (!session.permissions.includes("production.read")) {
    return <PermissionAlert message="No tienes permiso para consultar impresoras." />;
  }
  const payload = await apiGet<{ printers: PrinterRow[] }>("/costs/printers?includeInactive=true");
  if (!payload) return <PermissionAlert message="No tienes permiso para consultar impresoras." />;
  return (
    <PrintersAdmin printers={payload.printers} canManage={session.permissions.includes("production.manage")} />
  );
}
