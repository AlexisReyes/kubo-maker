import { EmptyState } from "../../../../components/empty-state";
import { PermissionAlert } from "../../../../components/permission-alert";
import { PrinterDetail, type PrinterRow } from "../../../../components/printers-admin";
import { apiGet, requireSession } from "../../../../lib/session";

export default async function PrinterPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!session.permissions.includes("production.read")) {
    return <PermissionAlert message="No tienes permiso para consultar impresoras." />;
  }
  const { id } = await params;
  const payload = await apiGet<{ printers: PrinterRow[] }>("/costs/printers?includeInactive=true");
  if (!payload) return <PermissionAlert message="No tienes permiso para consultar impresoras." />;
  const printer = payload.printers.find((item) => item.id === id);
  if (!printer) return <EmptyState message="Impresora no encontrada." />;
  return <PrinterDetail printer={printer} canManage={session.permissions.includes("production.manage")} />;
}
