"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { mutate } from "../lib/api";

export type MaterialRow = {
  id: string;
  name: string;
  materialType: string;
  brand: string | null;
  color: string | null;
  wastePercentage: string | null;
  isActive: boolean;
  stock: {
    remainingGrams: string;
    inventoryValue: string;
    costPerGram: string | null;
  };
};

export function MaterialsAdmin({ materials, canManage }: { materials: MaterialRow[]; canManage: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return materials;
    return materials.filter((material) =>
      `${material.name} ${material.materialType} ${material.brand ?? ""} ${material.color ?? ""}`
        .toLowerCase()
        .includes(term),
    );
  }, [materials, query]);

  async function createMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const waste = String(form.get("wastePercentage") ?? "").trim();
    setPending(true);
    setError(null);
    const result = await mutate("/api/v1/materials", "POST", {
      name: form.get("name"),
      materialType: form.get("materialType"),
      brand: form.get("brand") || null,
      color: form.get("color") || null,
      wastePercentage: waste === "" ? null : waste,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    formElement.reset();
    router.refresh();
  }

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      <label>
        Buscar
        <input value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      {canManage ? (
        <form className="form grid" onSubmit={createMaterial}>
          <h2>Nuevo material</h2>
          <label>
            Nombre
            <input name="name" required maxLength={150} />
          </label>
          <label>
            Tipo
            <input name="materialType" required maxLength={50} placeholder="PLA" />
          </label>
          <label>
            Marca
            <input name="brand" maxLength={100} />
          </label>
          <label>
            Color
            <input name="color" maxLength={100} />
          </label>
          <label>
            Desperdicio %
            <input name="wastePercentage" type="number" min="0" max="999.9999" step="0.0001" />
          </label>
          <button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Crear material"}
          </button>
        </form>
      ) : null}
      {visible.length === 0 ? <p className="empty">Sin materiales.</p> : null}
      {visible.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Material</th>
                <th>Existencia</th>
                <th>Costo por gramo</th>
                <th>Valor</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((material) => (
                <tr key={material.id}>
                  <td>
                    <Link href={`/panel/materials/${material.id}`}>{material.name}</Link>
                    <span className="meta">
                      {material.materialType}
                      {material.color ? ` · ${material.color}` : ""}
                      {material.wastePercentage ? ` · desperdicio ${material.wastePercentage}%` : ""}
                    </span>
                  </td>
                  <td>{material.stock.remainingGrams} g</td>
                  <td>{material.stock.costPerGram ? `$${material.stock.costPerGram}` : "—"}</td>
                  <td>${material.stock.inventoryValue}</td>
                  <td>{material.isActive ? "Activo" : "Inactivo"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
