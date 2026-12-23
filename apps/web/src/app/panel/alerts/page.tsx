import { AlertSettingsAdmin, type AlertSettingsPayload } from "../../../components/alert-settings-admin";
import { PermissionAlert } from "../../../components/permission-alert";
import { apiGet, requireSession } from "../../../lib/session";

export default async function AlertsPage() {
  await requireSession();
  const settings = await apiGet<AlertSettingsPayload>("/alerts/settings");
  if (!settings) {
    return <PermissionAlert message="No tienes permiso para configurar las alertas." />;
  }
  return <AlertSettingsAdmin settings={settings} />;
}
