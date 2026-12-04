"use client";

import { PASSWORD_MIN_LENGTH } from "@kubo-maker/shared";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { mutate } from "../lib/api";

export type ManagedUser = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  role: { id: string; name: string };
  failedAttempts: number;
  lockedUntil: string | null;
};

export type ManagedRole = {
  id: string;
  name: string;
  description: string | null;
};

export function UsersAdmin({ users, roles }: { users: ManagedUser[]; roles: ManagedRole[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return users;
    return users.filter((user) => `${user.name} ${user.email} ${user.role.name}`.toLowerCase().includes(term));
  }, [query, users]);

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setError(null);
    const result = await mutate("/api/v1/users", "POST", {
      name: form.get("name"),
      email: form.get("email"),
      password: form.get("password"),
      roleId: form.get("roleId"),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    formElement.reset();
    router.refresh();
  }

  async function setActive(user: ManagedUser) {
    setError(null);
    const result = await mutate(`/api/v1/users/${user.id}/active`, "PATCH", { active: !user.active });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  async function changeRole(user: ManagedUser, roleId: string) {
    if (roleId === user.role.id) return;
    setError(null);
    const result = await mutate(`/api/v1/users/${user.id}`, "PATCH", { roleId });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      <form className="form grid" onSubmit={createUser}>
        <h2>Nuevo usuario</h2>
        <label>
          Nombre
          <input name="name" required maxLength={150} />
        </label>
        <label>
          Correo
          <input name="email" type="email" required />
        </label>
        <label>
          Contraseña
          <input name="password" type="password" required minLength={PASSWORD_MIN_LENGTH} />
        </label>
        <label>
          Rol
          <select name="roleId" required defaultValue={roles[0]?.id ?? ""}>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={pending}>
          {pending ? "Guardando…" : "Crear usuario"}
        </button>
      </form>

      <label>
        Buscar
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre, correo o rol" />
      </label>

      {visible.length === 0 ? (
        <p className="empty">No hay usuarios que coincidan con la búsqueda.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Correo</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Acceso</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td>{user.email}</td>
                  <td>
                    <select value={user.role.id} onChange={(event) => void changeRole(user, event.target.value)}>
                      {roles.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>{user.active ? "Activo" : "Inactivo"}</td>
                  <td>
                    <button type="button" className="secondary" onClick={() => void setActive(user)}>
                      {user.active ? "Desactivar" : "Activar"}
                    </button>
                    {user.lockedUntil ? <span className="meta">Bloqueado</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
