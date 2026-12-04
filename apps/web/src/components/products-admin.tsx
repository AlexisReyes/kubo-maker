"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { mutate } from "../lib/api";
import type { ManagedCategory } from "./categories-admin";

export type ManagedProduct = {
  id: string;
  name: string;
  sku: string;
  salePrice: string;
  productType: string;
  isActive: boolean;
  category: { id: string; name: string };
};

export function ProductsAdmin({
  products,
  categories,
  canManage,
}: {
  products: ManagedProduct[];
  categories: ManagedCategory[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const activeCategories = categories.filter((category) => category.isActive);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return products;
    return products.filter((product) =>
      `${product.name} ${product.sku} ${product.category.name}`.toLowerCase().includes(term),
    );
  }, [products, query]);

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setError(null);
    const result = await mutate("/api/v1/products", "POST", {
      categoryId: form.get("categoryId"),
      name: form.get("name"),
      description: form.get("description") || null,
      characteristics: form.get("characteristics") || null,
      sku: form.get("sku"),
      salePrice: form.get("salePrice"),
      productType: form.get("productType"),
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
      {canManage ? (
        <form className="form grid" method="post" onSubmit={createProduct}>
          <h2>Nuevo producto</h2>
          <label>
            Nombre
            <input name="name" required maxLength={200} />
          </label>
          <label>
            SKU
            <input name="sku" required maxLength={100} />
          </label>
          <label>
            Precio
            <input name="salePrice" type="number" min="0" step="0.01" required />
          </label>
          <label>
            Tipo
            <select name="productType" defaultValue="STANDARD">
              <option value="STANDARD">Propio</option>
              <option value="CUSTOM">Personalizado</option>
            </select>
          </label>
          <label>
            Categoría
            <select name="categoryId" required defaultValue={activeCategories[0]?.id ?? ""}>
              {activeCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Descripción
            <input name="description" maxLength={5000} />
          </label>
          <label>
            Características
            <input name="characteristics" maxLength={5000} />
          </label>
          <button type="submit" disabled={pending || activeCategories.length === 0}>
            {pending ? "Guardando…" : "Crear producto"}
          </button>
        </form>
      ) : null}

      <label>
        Buscar
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre, SKU o categoría" />
      </label>

      {visible.length === 0 ? (
        <p className="empty">No hay productos que coincidan con la búsqueda.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>SKU</th>
                <th>Categoría</th>
                <th>Precio</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((product) => (
                <tr key={product.id}>
                  <td>
                    <Link href={`/panel/products/${product.id}`}>{product.name}</Link>
                  </td>
                  <td>{product.sku}</td>
                  <td>{product.category.name}</td>
                  <td>${product.salePrice}</td>
                  <td>{product.isActive ? "Activo" : "Inactivo"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
