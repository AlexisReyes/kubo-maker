"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mutate, mutateForm } from "../lib/api";

export type ProductDetail = {
  id: string;
  name: string;
  sku: string;
  salePrice: string;
  suggestedPrice: string | null;
  productType: string;
  description: string | null;
  characteristics: string | null;
  isActive: boolean;
  category: { id: string; name: string };
  variants: Array<{
    id: string;
    name: string;
    sku: string;
    salePrice: string | null;
    suggestedPrice: string | null;
    effectiveSalePrice: string;
    isActive: boolean;
    images: Array<{ id: string; filename: string; downloadPath: string; variantId: string | null }>;
  }>;
  images: Array<{ id: string; filename: string; downloadPath: string; variantId: string | null }>;
};

export function ProductDetailAdmin({ product, canManage }: { product: ProductDetail; canManage: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function createVariant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const salePriceRaw = String(form.get("salePrice") ?? "").trim();
    setPending(true);
    setError(null);
    const result = await mutate(`/api/v1/products/${product.id}/variants`, "POST", {
      name: form.get("name"),
      sku: form.get("sku"),
      salePrice: salePriceRaw === "" ? null : salePriceRaw,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    formElement.reset();
    router.refresh();
  }

  async function uploadImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError("Selecciona una imagen.");
      return;
    }
    const body = new FormData();
    body.append("file", file);
    const variantId = String(form.get("variantId") ?? "");
    if (variantId) body.append("variantId", variantId);
    setPending(true);
    setError(null);
    const result = await mutateForm(`/api/v1/products/${product.id}/images`, "POST", body);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    formElement.reset();
    router.refresh();
  }

  async function setActive() {
    if (!canManage) return;
    setError(null);
    const result = await mutate(`/api/v1/products/${product.id}/active`, "PATCH", {
      isActive: !product.isActive,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  async function deleteImage(imageId: string) {
    if (!canManage) return;
    setError(null);
    const result = await mutate(`/api/v1/products/${product.id}/images/${imageId}`, "DELETE");
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      <div className="banner">
        <p>
          <strong>{product.name}</strong> · {product.sku} · venta ${product.salePrice}
          {product.suggestedPrice ? ` · sugerido $${product.suggestedPrice}` : " · sin precio sugerido"}
        </p>
        <p className="meta">
          {product.category.name} · {product.productType === "CUSTOM" ? "Personalizado" : "Propio"} ·{" "}
          {product.isActive ? "Activo" : "Inactivo"}
        </p>
        {product.description ? <p>{product.description}</p> : null}
        {product.characteristics ? <p className="meta">{product.characteristics}</p> : null}
        {canManage ? (
          <button type="button" className="secondary" onClick={() => void setActive()}>
            {product.isActive ? "Desactivar producto" : "Activar producto"}
          </button>
        ) : null}
      </div>

      <section className="stack">
        <h2>Variantes</h2>
        {product.variants.length === 0 ? <p className="empty">Sin variantes.</p> : null}
        {product.variants.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>SKU</th>
                  <th>Precio propio</th>
                  <th>Precio efectivo</th>
                  <th>Sugerido</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {product.variants.map((variant) => (
                  <tr key={variant.id}>
                    <td>{variant.name}</td>
                    <td>{variant.sku}</td>
                    <td>{variant.salePrice ?? "Heredado"}</td>
                    <td>${variant.effectiveSalePrice}</td>
                    <td>{variant.suggestedPrice ? `$${variant.suggestedPrice}` : "—"}</td>
                    <td>{variant.isActive ? "Activa" : "Inactiva"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {canManage ? (
          <form className="form grid" method="post" onSubmit={createVariant}>
            <h3>Nueva variante</h3>
            <label>
              Nombre
              <input name="name" required maxLength={150} />
            </label>
            <label>
              SKU
              <input name="sku" required maxLength={100} />
            </label>
            <label>
              Precio (vacío = hereda)
              <input name="salePrice" type="number" min="0" step="0.01" />
            </label>
            <button type="submit" disabled={pending}>
              {pending ? "Guardando…" : "Crear variante"}
            </button>
          </form>
        ) : null}
      </section>

      <section className="stack">
        <h2>Fotografías</h2>
        {(() => {
          const images = [
            ...product.images.map((image) => ({ ...image, label: "Producto" })),
            ...product.variants.flatMap((variant) =>
              variant.images.map((image) => ({ ...image, label: variant.name })),
            ),
          ];
          if (images.length === 0) {
            return <p className="empty">Sin fotografías.</p>;
          }
          return (
            <div className="media-grid">
              {images.map((image) => (
                <figure key={image.id} className="media-card">
                  <img src={image.downloadPath} alt={image.filename} />
                  <figcaption>
                    {image.label}: {image.filename}
                    {canManage ? (
                      <button type="button" className="secondary" onClick={() => void deleteImage(image.id)}>
                        Eliminar
                      </button>
                    ) : null}
                  </figcaption>
                </figure>
              ))}
            </div>
          );
        })()}
        {canManage ? (
          <form className="form grid" method="post" encType="multipart/form-data" onSubmit={uploadImage}>
            <h3>Subir fotografía</h3>
            <label>
              Archivo
              <input name="file" type="file" accept="image/jpeg,image/png,image/webp" required />
            </label>
            <label>
              Variante (opcional)
              <select name="variantId" defaultValue="">
                <option value="">Producto</option>
                {product.variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" disabled={pending}>
              {pending ? "Subiendo…" : "Subir imagen"}
            </button>
          </form>
        ) : null}
      </section>
    </section>
  );
}
