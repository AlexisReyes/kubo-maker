import { QuotesAdmin, type QuoteSummary } from "../../../components/quotes-admin";
import { apiGet, requireSession } from "../../../lib/session";
import { PermissionAlert } from "../../../components/permission-alert";

export default async function QuotesPage() {
  const session = await requireSession();
  const canRead = session.permissions.includes("quotes.read");
  const canManage = session.permissions.includes("quotes.manage");
  if (!canRead) {
    return <PermissionAlert message="No tienes permiso para consultar cotizaciones." />;
  }
  const quotes = await apiGet<{ quotes: QuoteSummary[] }>("/quotes?limit=100");
  if (!quotes) {
    return <PermissionAlert message="No se pudieron cargar las cotizaciones." />;
  }
  return <QuotesAdmin quotes={quotes.quotes} canManage={canManage} />;
}
