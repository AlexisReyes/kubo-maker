import { apiGet } from "../../../lib/session";

type AuditEvent = {
  id: string;
  action: string;
  entityType: string | null;
  createdAt: string;
  userId: string | null;
};

export default async function AuditPage() {
  const audit = await apiGet<{ events: AuditEvent[] }>("/audit-logs");
  if (!audit) {
    return <p className="banner error">No tienes permiso para consultar la auditoría.</p>;
  }
  if (audit.events.length === 0) {
    return (
      <section className="stack">
        <h1>Auditoría</h1>
        <p className="empty">Todavía no hay eventos registrados.</p>
      </section>
    );
  }
  return (
    <section className="stack">
      <h1>Auditoría</h1>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Acción</th>
              <th>Entidad</th>
            </tr>
          </thead>
          <tbody>
            {audit.events.map((event) => (
              <tr key={event.id}>
                <td>{new Date(event.createdAt).toISOString()}</td>
                <td>{event.action}</td>
                <td>{event.entityType ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
