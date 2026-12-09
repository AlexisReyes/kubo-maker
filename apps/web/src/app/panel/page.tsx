import { PanelDashboard, type DashboardPayload } from "@/components/panel-dashboard";
import { apiGet, requireSession } from "@/lib/session";

export default async function PanelPage() {
  const session = await requireSession();
  const dashboard = await apiGet<DashboardPayload>("/dashboard");
  if (!dashboard) {
    throw new Error("Dashboard is unavailable.");
  }
  return (
    <PanelDashboard
      email={session.email}
      canRegisterExpense={session.permissions.includes("payments.manage")}
      dashboard={dashboard}
    />
  );
}
