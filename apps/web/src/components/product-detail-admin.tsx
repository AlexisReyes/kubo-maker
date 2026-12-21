"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { CatalogSelect } from "@/components/catalog-select";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate, mutateForm } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

export type ProductDetail = {
  id: string;
  name: string;
  sku: string;
  salePrice: string;
  suggestedPrice: string | null;
  distributorPrice: string | null;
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
    distributorPrice: string | null;
    effectiveSalePrice: string;
    effectiveDistributorPrice: string | null;
    isActive: boolean;
    images: Array<{ id: string; filename: string; downloadPath: string; variantId: string | null }>;
  }>;
  images: Array<{ id: string; filename: string; downloadPath: string; variantId: string | null }>;
};

export function ProductDetailAdmin({ product, canManage }: { product: ProductDetail; canManage: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const isOwn = product.productType === "STANDARD";
  const headerDescription = [
    `${product.sku} · venta $${product.salePrice}`,
    product.suggestedPrice ? `sugerido $${product.suggestedPrice}` : "sin precio sugerido",
    ...(isOwn && product.distributorPrice ? [`distribuidor $${product.distributorPrice}`] : []),
    product.category.name,
    product.productType === "CUSTOM" ? "Personalizado" : "Propio",
  ].join(" · ");

  async function createVariant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const salePriceRaw = String(form.get("salePrice") ?? "").trim();
    const distributorPriceRaw = String(form.get("distributorPrice") ?? "").trim();
    setPending(true);
    const result = await mutate(`/api/v1/products/${product.id}/variants`, "POST", {
      name: form.get("name"),
      sku: form.get("sku"),
      salePrice: salePriceRaw === "" ? null : salePriceRaw,
      ...(isOwn ? { distributorPrice: distributorPriceRaw === "" ? null : distributorPriceRaw } : {}),
    });
    setPending(false);
    if (!notifyResult(result, "Variante creada.")) return;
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
      toast.error("Selecciona una imagen.");
      return;
    }
    const body = new FormData();
    body.append("file", file);
    const variantId = String(form.get("variantId") ?? "");
    if (variantId) body.append("variantId", variantId);
    setPending(true);
    const result = await mutateForm(`/api/v1/products/${product.id}/images`, "POST", body);
    setPending(false);
    if (!notifyResult(result, "Imagen subida.")) return;
    formElement.reset();
    router.refresh();
  }

  async function setActive() {
    if (!canManage) return;
    const result = await mutate(`/api/v1/products/${product.id}/active`, "PATCH", {
      isActive: !product.isActive,
    });
    if (!notifyResult(result, product.isActive ? "Producto desactivado." : "Producto activado.")) return;
    router.refresh();
  }

  async function deleteImage(imageId: string) {
    if (!canManage) return;
    const result = await mutate(`/api/v1/products/${product.id}/images/${imageId}`, "DELETE");
    if (!notifyResult(result, "Imagen eliminada.")) return;
    router.refresh();
  }

  const images = [
    ...product.images.map((image) => ({ ...image, label: "Producto" })),
    ...product.variants.flatMap((variant) =>
      variant.images.map((image) => ({ ...image, label: variant.name })),
    ),
  ];

  return (
    <section className="grid gap-4">
      <PageHeader
        title={product.name}
        description={headerDescription}
        actions={
          <>
            <StatusBadge active={product.isActive} />
            {canManage ? (
              <Button type="button" variant="outline" onClick={() => void setActive()}>
                {product.isActive ? "Desactivar producto" : "Activar producto"}
              </Button>
            ) : null}
          </>
        }
      />

      {product.description || product.characteristics ? (
        <Card>
          <CardContent className="grid gap-2 pt-6">
            {product.description ? <p className="text-sm">{product.description}</p> : null}
            {product.characteristics ? (
              <p className="text-sm text-muted-foreground">{product.characteristics}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Variantes</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {product.variants.length === 0 ? (
            <EmptyState message="Sin variantes." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Precio propio</TableHead>
                  <TableHead>Precio efectivo</TableHead>
                  <TableHead>Sugerido</TableHead>
                  {isOwn ? <TableHead>Precio distribuidor</TableHead> : null}
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {product.variants.map((variant) => (
                  <TableRow key={variant.id}>
                    <TableCell>{variant.name}</TableCell>
                    <TableCell>{variant.sku}</TableCell>
                    <TableCell>{variant.salePrice ?? "Heredado"}</TableCell>
                    <TableCell>${variant.effectiveSalePrice}</TableCell>
                    <TableCell>{variant.suggestedPrice ? `$${variant.suggestedPrice}` : "—"}</TableCell>
                    {isOwn ? (
                      <TableCell>
                        {variant.effectiveDistributorPrice ? `$${variant.effectiveDistributorPrice}` : "—"}
                        {variant.distributorPrice === null && variant.effectiveDistributorPrice ? " (heredado)" : ""}
                      </TableCell>
                    ) : null}
                    <TableCell>{variant.isActive ? "Activa" : "Inactiva"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {canManage ? (
            <form className="grid gap-4 border-t pt-4" method="post" onSubmit={createVariant}>
              <h3 className="text-sm font-medium">Nueva variante</h3>
              <Field label="Nombre">
                <Input name="name" required maxLength={150} />
              </Field>
              <Field label="SKU">
                <Input name="sku" required maxLength={100} />
              </Field>
              <Field label="Precio (vacío = hereda)">
                <Input name="salePrice" type="number" min="0" step="0.01" />
              </Field>
              {isOwn ? (
                <Field label="Precio distribuidor (vacío = hereda)">
                  <Input name="distributorPrice" type="number" min="0" step="0.01" />
                </Field>
              ) : null}
              <Button type="submit" disabled={pending}>
                {pending ? "Guardando…" : "Crear variante"}
              </Button>
            </form>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Fotografías</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {images.length === 0 ? (
            <EmptyState message="Sin fotografías." />
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              {images.map((image) => (
                <figure key={image.id} className="grid gap-2 overflow-hidden rounded-lg border">
                  {/* Dynamic API-served photos; Next Image needs known remote patterns. */}
                  {/* biome-ignore lint/performance/noImgElement: product photos are served from authenticated API paths */}
                  <img src={image.downloadPath} alt={image.filename} className="aspect-square w-full object-cover" />
                  <figcaption className="grid gap-2 p-2 text-xs text-muted-foreground">
                    <span>
                      {image.label}: {image.filename}
                    </span>
                    {canManage ? (
                      <Button type="button" variant="outline" size="sm" onClick={() => void deleteImage(image.id)}>
                        Eliminar
                      </Button>
                    ) : null}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
          {canManage ? (
            <form
              className="grid gap-4 border-t pt-4"
              method="post"
              encType="multipart/form-data"
              onSubmit={uploadImage}
            >
              <h3 className="text-sm font-medium">Subir fotografía</h3>
              <Field label="Archivo">
                <Input name="file" type="file" accept="image/jpeg,image/png,image/webp" required />
              </Field>
              <Field label="Variante (opcional)">
                <CatalogSelect
                  name="variantId"
                  defaultValue=""
                  options={[
                    { value: "", label: "Producto" },
                    ...product.variants.map((variant) => ({ value: variant.id, label: variant.name })),
                  ]}
                />
              </Field>
              <Button type="submit" disabled={pending}>
                {pending ? "Subiendo…" : "Subir imagen"}
              </Button>
            </form>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}