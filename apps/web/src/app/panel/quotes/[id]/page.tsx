import { QuoteDetailAdmin, type QuoteDetail } from "../../../../components/quote-detail-admin";
import { apiGet, requireSession } from "../../../../lib/session";
import { PermissionAlert } from "../../../../components/permission-alert";

export default async function QuoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const canRead = session.permissions.includes("quotes.read");
  const canManage = session.permissions.includes("quotes.manage");
  if (!canRead) {
    return <PermissionAlert message="No tienes permiso para consultar cotizaciones." />;
  }
  const { id } = await params;
  const quote = await apiGet<QuoteDetail>(`/quotes/${id}`);
  if (!quote) {
    return <PermissionAlert message="No se pudo cargar la cotización." />;
  }
  return <QuoteDetailAdmin quote={quote} canManage={canManage} />;
}
