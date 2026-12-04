"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { mutate } from "../lib/api";

export type ManagedCustomer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  isActive: boolean;
};

export function CustomersAdmin({
  customers,
  canManage,
}: {
  customers: ManagedCustomer[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return customers;
    return customers.filter((customer) =>
      `${customer.name} ${customer.phone ?? ""} ${customer.email ?? ""}`.toLowerCase().includes(term),
    );
  }, [customers, query]);

  async function createCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setError(null);
    const result = await mutate("/api/v1/customers", "POST", {
      name: form.get("name"),
      phone: form.get("phone") || null,
      email: form.get("email") || null,
      notes: form.get("notes") || null,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    formElement.reset();
    router.refresh();
  }

  async function setActive(customer: ManagedCustomer) {
    if (!canManage) return;
    setError(null);
    const result = await mutate(`/api/v1/customers/${customer.id}/active`, "PATCH", {
      isActive: !customer.isActive,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      {canManage ? (
        <form className="form grid" method="post" onSubmit={createCustomer}>
          <h2>Nuevo cliente</h2>
          <label>
            Nombre
            <input name="name" required maxLength={200} />
          </label>
          <label>
            Teléfono
            <input name="phone" maxLength={30} />
          </label>
          <label>
            Correo
            <input name="email" type="email" maxLength={255} />
          </label>
          <label>
            Notas
            <input name="notes" maxLength={5000} />
          </label>
          <button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Crear cliente"}
          </button>
        </form>
      ) : null}

      <label>
        Buscar
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre, teléfono o correo" />
      </label>

      {visible.length === 0 ? (
        <p className="empty">No hay clientes que coincidan con la búsqueda.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Teléfono</th>
                <th>Correo</th>
                <th>Estado</th>
                {canManage ? <th>Acciones</th> : null}
              </tr>
            </thead>
            <tbody>
              {visible.map((customer) => (
                <tr key={customer.id}>
                  <td>
                    <Link href={`/panel/customers/${customer.id}`}>{customer.name}</Link>
                  </td>
                  <td>{customer.phone ?? "—"}</td>
                  <td>{customer.email ?? "—"}</td>
                  <td>{customer.isActive ? "Activo" : "Inactivo"}</td>
                  {canManage ? (
                    <td>
                      <button type="button" className="secondary" onClick={() => void setActive(customer)}>
                        {customer.isActive ? "Desactivar" : "Activar"}
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
