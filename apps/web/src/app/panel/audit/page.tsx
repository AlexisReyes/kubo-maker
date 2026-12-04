import { apiGet } from "../../../lib/session";

const PAGE_SIZE = 20;
const MAX_PAGE = 10_000;
const FILTER_MAX_LENGTH = 100;

type AuditEvent = {
  id: string;
  action: string;
  entityType: string | null;
  createdAt: string;
};

type AuditPageData = {
  events: AuditEvent[];
  total: number;
  actions: string[];
  entityTypes: string[];
  timeZone: string | null;
};

type AuditSearch = {
  action?: string | string[];
  entityType?: string | string[];
  date?: string | string[];
  page?: string | string[];
};

type AuditFilters = {
  action: string;
  entityType: string;
  date: string;
};

export default async function AuditPage({ searchParams }: { searchParams: Promise<AuditSearch> }) {
  const params = await searchParams;
  const rawAction = single(params.action);
  const rawEntityType = single(params.entityType);
  const rawDate = single(params.date);
  const actionInvalid = rawAction.length > FILTER_MAX_LENGTH;
  const entityInvalid = rawEntityType.length > FILTER_MAX_LENGTH;
  const action = actionInvalid ? "" : rawAction;
  const entityType = entityInvalid ? "" : rawEntityType;
  const date = calendarDate(rawDate);
  const page = pageNumber(single(params.page));
  const filters: AuditFilters = { action, entityType, date: date ?? "" };
  const query = new URLSearchParams({
    limit: String(PAGE_SIZE),
    offset: String((page - 1) * PAGE_SIZE),
  });
  if (action) query.set("action", action);
  if (entityType) query.set("entityType", entityType);
  if (date) query.set("date", date);

  const audit = await apiGet<AuditPageData>(`/audit-logs?${query}`);
  if (!audit) {
    return <p className="banner error">No tienes permiso para consultar la auditoría.</p>;
  }

  const hasFilters = Boolean(rawAction || rawEntityType || rawDate);
  const pageCount = Math.max(1, Math.ceil(audit.total / PAGE_SIZE));
  const rangeStart = audit.events.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = (page - 1) * PAGE_SIZE + audit.events.length;

  return (
    <section className="stack">
      <h1>Auditoría</h1>
      <p className="meta">
        Los eventos más recientes aparecen primero. La fecha corresponde al día en el calendario del negocio.
      </p>
      <FilterForm
        filters={filters}
        rawDate={rawDate}
        actions={optionsWithCurrent(audit.actions, action)}
        entityTypes={optionsWithCurrent(audit.entityTypes, entityType)}
        hasFilters={hasFilters}
      />
      {actionInvalid || entityInvalid ? (
        <p className="banner error">La acción y la entidad admiten hasta 100 caracteres.</p>
      ) : null}
      {rawDate && !date ? <p className="banner error">La fecha no es válida.</p> : null}
      {audit.events.length === 0 ? (
        <p className="empty">
          {audit.total === 0 && !hasFilters
            ? "Todavía no hay eventos registrados."
            : audit.total === 0
              ? "No hay eventos que coincidan con los filtros."
              : "No hay eventos en esta página."}
        </p>
      ) : (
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
                  <td>{formatCreatedAt(event.createdAt, audit.timeZone)}</td>
                  <td>{event.action}</td>
                  <td>{event.entityType ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {audit.total > 0 ? (
        <nav className="actions" aria-label="Paginación">
          {page > 1 ? (
            <a className="button secondary" href={auditHref(page - 1, filters)}>
              Anterior
            </a>
          ) : (
            <button type="button" className="secondary" disabled>
              Anterior
            </button>
          )}
          <span>
            {rangeStart}–{rangeEnd} de {audit.total}
            {pageCount > 1 || page > 1 ? ` · Página ${page} de ${pageCount}` : ""}
          </span>
          {page < pageCount ? (
            <a className="button secondary" href={auditHref(page + 1, filters)}>
              Siguiente
            </a>
          ) : (
            <button type="button" className="secondary" disabled>
              Siguiente
            </button>
          )}
        </nav>
      ) : null}
    </section>
  );
}

function FilterForm({
  filters,
  rawDate,
  actions,
  entityTypes,
  hasFilters,
}: {
  filters: AuditFilters;
  rawDate: string;
  actions: string[];
  entityTypes: string[];
  hasFilters: boolean;
}) {
  return (
    <form className="form grid" method="get">
      <label>
        Acción
        <select name="action" defaultValue={filters.action}>
          <option value="">Todas</option>
          {actions.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
      <label>
        Entidad
        <select name="entityType" defaultValue={filters.entityType}>
          <option value="">Todas</option>
          {entityTypes.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
      <label>
        Fecha
        <input name="date" type="date" defaultValue={rawDate} />
      </label>
      <div className="actions">
        <button type="submit">Filtrar</button>
        {hasFilters ? (
          <a className="button secondary" href="/panel/audit">
            Limpiar
          </a>
        ) : null}
      </div>
    </form>
  );
}

function single(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() ?? "";
}

function pageNumber(value: string): number {
  const parsed = Number(value);
  if (!value || !Number.isInteger(parsed) || parsed < 1 || parsed > MAX_PAGE) return 1;
  return parsed;
}

function calendarDate(value: string): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return undefined;
  }
  return value;
}

function optionsWithCurrent(options: string[], current: string): string[] {
  if (!current || options.includes(current)) return options;
  return [...options, current].sort((left, right) => left.localeCompare(right, "es"));
}

function auditHref(page: number, filters: AuditFilters): string {
  const params = new URLSearchParams();
  if (filters.action) params.set("action", filters.action);
  if (filters.entityType) params.set("entityType", filters.entityType);
  if (filters.date) params.set("date", filters.date);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/panel/audit?${query}` : "/panel/audit";
}

function formatCreatedAt(value: string, timeZone: string | null): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const options: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" };
  if (timeZone) options.timeZone = timeZone;
  try {
    return new Intl.DateTimeFormat("es-MX", options).format(date);
  } catch {
    return new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" }).format(date);
  }
}
