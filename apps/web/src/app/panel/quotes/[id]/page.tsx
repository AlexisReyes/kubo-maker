import { QuoteDetailAdmin, type QuoteDetail } from "../../../../components/quote-detail-admin";
import { apiGet, requireSession } from "../../../../lib/session";

export default async function QuoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const canRead = session.permissions.includes("quotes.read");
  const canManage = session.permissions.includes("quotes.manage");
  if (!canRead) {
    return <p className="banner error">No tienes permiso para consultar cotizaciones.</p>;
  }
  const { id } = await params;
  const quote = await apiGet<QuoteDetail>(`/quotes/${id}`);
  if (!quote) {
    return <p className="banner error">No se pudo cargar la cotización.</p>;
  }
  return (
    <section className="stack">
      <h1>Cotización</h1>
      <QuoteDetailAdmin quote={quote} canManage={canManage} />
    </section>
  );
}
