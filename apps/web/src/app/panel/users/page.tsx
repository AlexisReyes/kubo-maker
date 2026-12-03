import { UsersAdmin, type ManagedRole, type ManagedUser } from "../../../components/users-admin";
import { apiGet } from "../../../lib/session";

export default async function UsersPage() {
  const users = await apiGet<{ users: ManagedUser[] }>("/users");
  const roles = await apiGet<{ roles: ManagedRole[] }>("/roles");
  if (!users || !roles) {
    return <p className="banner error">No tienes permiso para administrar usuarios.</p>;
  }
  return (
    <section className="stack">
      <h1>Usuarios</h1>
      <UsersAdmin users={users.users} roles={roles.roles} />
    </section>
  );
}
