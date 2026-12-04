import { UsersAdmin, type ManagedRole, type ManagedUser } from "../../../components/users-admin";
import { apiGet } from "../../../lib/session";
import { PermissionAlert } from "../../../components/permission-alert";

export default async function UsersPage() {
  const users = await apiGet<{ users: ManagedUser[] }>("/users");
  const roles = await apiGet<{ roles: ManagedRole[] }>("/roles");
  if (!users || !roles) {
    return <PermissionAlert message="No tienes permiso para administrar usuarios." />;
  }
  return (
    <UsersAdmin users={users.users} roles={roles.roles} />
  );
}
