"use client";

import { PASSWORD_MIN_LENGTH } from "@kubo-maker/shared";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { Field, SelectControl } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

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
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return users;
    return users.filter((user) => `${user.name} ${user.email} ${user.role.name}`.toLowerCase().includes(term));
  }, [query, users]);

  async function createUser(form: FormData) {
    const result = await mutate("/api/v1/users", "POST", {
      name: form.get("name"),
      email: form.get("email"),
      password: form.get("password"),
      roleId: form.get("roleId"),
    });
    if (!notifyResult(result, "Usuario creado.")) return false;
    router.refresh();
    return true;
  }

  async function setActive(user: ManagedUser) {
    const result = await mutate(`/api/v1/users/${user.id}/active`, "PATCH", { active: !user.active });
    if (!notifyResult(result, user.active ? "Usuario desactivado." : "Usuario activado.")) return;
    router.refresh();
  }

  async function changeRole(user: ManagedUser, roleId: string) {
    if (roleId === user.role.id) return;
    const result = await mutate(`/api/v1/users/${user.id}`, "PATCH", { roleId });
    if (!notifyResult(result, "Rol actualizado.")) return;
    router.refresh();
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Usuarios"
        actions={
          <FormDialog triggerLabel="Nuevo usuario" title="Nuevo usuario" submitLabel="Crear usuario" onSubmit={createUser}>
            <Field label="Nombre">
              <Input name="name" required maxLength={150} />
            </Field>
            <Field label="Correo">
              <Input name="email" type="email" required />
            </Field>
            <Field label="Contraseña">
              <Input name="password" type="password" required minLength={PASSWORD_MIN_LENGTH} />
            </Field>
            <Field label="Rol">
              <SelectControl name="roleId" required defaultValue={roles[0]?.id ?? ""}>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </SelectControl>
            </Field>
          </FormDialog>
        }
      />

      <Field label="Buscar">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre, correo o rol" />
      </Field>

      {visible.length === 0 ? (
        <EmptyState message="No hay usuarios que coincidan con la búsqueda." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Correo</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Acceso</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.name}</TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>
                      <SelectControl
                        value={user.role.id}
                        onChange={(event) => void changeRole(user, event.target.value)}
                        aria-label={`Rol de ${user.name}`}
                      >
                        {roles.map((role) => (
                          <option key={role.id} value={role.id}>
                            {role.name}
                          </option>
                        ))}
                      </SelectControl>
                    </TableCell>
                    <TableCell>
                      <StatusBadge active={user.active} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => void setActive(user)}>
                          {user.active ? "Desactivar" : "Activar"}
                        </Button>
                        {user.lockedUntil ? <span className="text-sm text-muted-foreground">Bloqueado</span> : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
