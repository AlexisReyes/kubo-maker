import { DashboardRangeError, parseDashboardRangeDays, type DashboardRangeDays } from "@kubo-maker/shared";
import { redirect } from "next/navigation";
import { PanelDashboard, type DashboardPayload } from "@/components/panel-dashboard";
import { apiGet, requireSession } from "@/lib/session";

type PanelSearch = {
  days?: string | string[];
};

export default async function PanelPage({ searchParams }: { searchParams: Promise<PanelSearch> }) {
  const session = await requireSession();
  const params = await searchParams;
  const days = dashboardDays(Array.isArray(params.days) ? params.days[0] : params.days);
  const dashboard = await apiGet<DashboardPayload>(`/dashboard?days=${days}`);
  if (!dashboard) {
    throw new Error("Dashboard is unavailable.");
  }
  return (
    <PanelDashboard
      email={session.email}
      canRegisterExpense={session.permissions.includes("payments.manage")}
      dashboard={dashboard}
      rangeDays={days}
    />
  );
}

function dashboardDays(value: string | undefined): DashboardRangeDays {
  try {
    return parseDashboardRangeDays(value);
  } catch (error) {
    if (error instanceof DashboardRangeError) redirect("/panel");
    throw error;
  }
}
