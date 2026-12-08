import {
  MaintenanceAdmin,
  type MaintenanceReminders,
  type MaintenanceScheduleRow,
  type MaintenanceStatusFilter,
} from "../../../components/maintenance-admin";
import { PermissionAlert } from "../../../components/permission-alert";
import { apiGet, requireSession } from "../../../lib/session";

const PAGE_SIZE = 20;

type MaintenanceSearch = {
  status?: string | string[];
  page?: string | string[];
};

type MaintenancePayload = {
  schedules: MaintenanceScheduleRow[];
  reminders: MaintenanceReminders;
  total: number;
  limit: number;
  offset: number;
};

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<MaintenanceSearch> }) {
  const session = await requireSession();
  if (!session.permissions.includes("production.read")) {
    return <PermissionAlert message="No tienes permiso para consultar el taller." />;
  }

  const params = await searchParams;
  const status = parseStatus(single(params.status));
  const page = pageNumber(single(params.page));
  const query = new URLSearchParams({
    status,
    limit: String(PAGE_SIZE),
    offset: String((page - 1) * PAGE_SIZE),
  });

  const payload = await apiGet<MaintenancePayload>(`/maintenance?${query}`);
  if (!payload) return <PermissionAlert message="No tienes permiso para consultar el mantenimiento." />;

  const pageCount = Math.max(1, Math.ceil(payload.total / PAGE_SIZE));
  const rangeStart = payload.schedules.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = (page - 1) * PAGE_SIZE + payload.schedules.length;

  return (
    <MaintenanceAdmin
      schedules={payload.schedules}
      reminders={payload.reminders}
      canManage={session.permissions.includes("production.manage")}
      status={status}
      page={page}
      pageCount={pageCount}
      total={payload.total}
      rangeStart={rangeStart}
      rangeEnd={rangeEnd}
    />
  );
}

function single(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function pageNumber(value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return 1;
  return parsed;
}

function parseStatus(value: string): MaintenanceStatusFilter {
  if (value === "ALL" || value === "OVERDUE" || value === "SCHEDULED" || value === "SOON") return value;
  return "SOON";
}
