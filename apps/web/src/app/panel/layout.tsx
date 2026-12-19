import { PanelNav } from "../../components/panel-nav";
import { SessionKeepAlive } from "../../components/session-keep-alive";
import { filterNavByPermissions } from "../../lib/navigation";
import { requireSession } from "../../lib/session";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const groups = filterNavByPermissions(session.permissions);

  return (
    <PanelNav groups={groups} userName={session.name} roleName={session.role.name}>
      <SessionKeepAlive />
      {children}
    </PanelNav>
  );
}
