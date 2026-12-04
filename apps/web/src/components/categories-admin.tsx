"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { mutate } from "../lib/api";

export type ManagedCategory = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
};

export function CategoriesAdmin({
  categories,
  canManage,
}: {
  categories: ManagedCategory[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return categories;
    return categories.filter((category) =>
      `${category.name} ${category.description ?? ""}`.toLowerCase().includes(term),
    );
  }, [categories, query]);

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setError(null);
    const result = await mutate("/api/v1/categories", "POST", {
      name: form.get("name"),
      description: form.get("description") || null,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    formElement.reset();
    router.refresh();
  }

  async function setActive(category: ManagedCategory) {
    if (!canManage) return;
    setError(null);
    const result = await mutate(`/api/v1/categories/${category.id}/active`, "PATCH", {
      isActive: !category.isActive,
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
        <form className="form grid" method="post" onSubmit={createCategory}>
          <h2>Nueva categoría</h2>
          <label>
            Nombre
            <input name="name" required maxLength={100} />
          </label>
          <label>
            Descripción
            <input name="description" maxLength={5000} />
          </label>
          <button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Crear categoría"}
          </button>
        </form>
      ) : null}

      <label>
        Buscar
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre" />
      </label>

      {visible.length === 0 ? (
        <p className="empty">No hay categorías que coincidan con la búsqueda.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Descripción</th>
                <th>Estado</th>
                {canManage ? <th>Acciones</th> : null}
              </tr>
            </thead>
            <tbody>
              {visible.map((category) => (
                <tr key={category.id}>
                  <td>{category.name}</td>
                  <td>{category.description ?? "—"}</td>
                  <td>{category.isActive ? "Activa" : "Inactiva"}</td>
                  {canManage ? (
                    <td>
                      <button type="button" className="secondary" onClick={() => void setActive(category)}>
                        {category.isActive ? "Desactivar" : "Activar"}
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
