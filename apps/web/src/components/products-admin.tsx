"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CatalogSelect } from "@/components/catalog-select";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { FinishedReceiptDialog } from "@/components/finished-receipt-dialog";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";
import type { ManagedCategory } from "./categories-admin";

export type ManagedProduct = {
  id: string;
  name: string;
  description: string | null;
  sku: string;
  salePrice: string;
  unitCost: string | null;
  distributorPrice: string | null;
  productType: string;
  isActive: boolean;
  categoryId: string;
  category: { id: string; name: string };
  variants?: Array<{ id: string; name: string; sku: string; isActive: boolean }>;
};

function freeStockLabel(product: ManagedProduct, stockByProductId: Record<string, string> | null): string {
  if (product.productType !== "STANDARD" || stockByProductId === null) return "—";
  return stockByProductId[product.id] ?? "0.0000";
}

export function ProductsAdmin({
  products,
  categories,
  canManage,
  canReceive,
  stockByProductId,
}: {
  products: ManagedProduct[];
  categories: ManagedCategory[];
  canManage: boolean;
  canReceive: boolean;
  stockByProductId: Record<string, string> | null;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [newProductType, setNewProductType] = useState("STANDARD");
  const activeCategories = categories.filter((category) => category.isActive);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return products;
    return products.filter((product) =>
      `${product.name} ${product.sku} ${product.category.name}`.toLowerCase().includes(term),
    );
  }, [products, query]);

  async function createProduct(form: FormData) {
    if (!canManage) return false;
    const result = await mutate("/api/v1/products", "POST", {
      categoryId: form.get("categoryId"),
      name: form.get("name"),
      description: form.get("description") || null,
      characteristics: form.get("characteristics") || null,
      sku: form.get("sku"),
      salePrice: form.get("salePrice"),
      unitCost: form.get("unitCost") || null,
      distributorPrice: newProductType === "STANDARD" ? form.get("distributorPrice") || null : null,
      productType: newProductType,
    });
    if (!notifyResult(result, "Producto creado.")) return false;
    setNewProductType("STANDARD");
    router.refresh();
    return true;
  }

  async function updateProduct(product: ManagedProduct, form: FormData) {
    if (!canManage) return false;
    const result = await mutate(`/api/v1/products/${product.id}`, "PATCH", {
      name: form.get("name"),
      description: form.get("description") || null,
      categoryId: form.get("categoryId"),
      salePrice: form.get("salePrice"),
      unitCost: form.get("unitCost") || null,
      ...(product.productType === "STANDARD" ? { distributorPrice: form.get("distributorPrice") || null } : {}),
    });
    if (!notifyResult(result, "Producto actualizado.")) return false;
    router.refresh();
    return true;
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Productos"
        actions={
          canManage ? (
            <FormDialog
              triggerLabel="Nuevo producto"
              title="Nuevo producto"
              submitLabel="Crear producto"
              onSubmit={createProduct}
            >
              <Field label="Nombre">
                <Input name="name" required maxLength={200} />
              </Field>
              <Field label="SKU">
                <Input name="sku" required maxLength={100} />
              </Field>
              <Field label="Precio">
                <Input name="salePrice" type="number" min="0" step="0.01" required />
              </Field>
              <Field label="Costo">
                <Input name="unitCost" type="number" min="0" step="0.01" />
              </Field>
              {newProductType === "STANDARD" ? (
                <Field label="Precio distribuidor" hint="Vacío = igual al precio.">
                  <Input name="distributorPrice" type="number" min="0" step="0.01" />
                </Field>
              ) : null}
              <Field label="Tipo">
                <CatalogSelect
                  name="productType"
                  value={newProductType}
                  onValueChange={setNewProductType}
                  options={[
                    { value: "STANDARD", label: "Propio" },
                    { value: "CUSTOM", label: "Personalizado" },
                  ]}
                />
              </Field>
              <Field label="Categoría">
                <CatalogSelect
                  name="categoryId"
                  required
                  defaultValue={activeCategories[0]?.id ?? ""}
                  options={activeCategories.map((category) => ({ value: category.id, label: category.name }))}
                />
              </Field>
              <Field label="Descripción">
                <Input name="description" maxLength={5000} />
              </Field>
              <Field label="Características">
                <Input name="characteristics" maxLength={5000} />
              </Field>
            </FormDialog>
          ) : null
        }
      />

      <Field label="Buscar">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nombre, SKU o categoría"
        />
      </Field>

      {visible.length === 0 ? (
        <EmptyState message="No hay productos que coincidan con la búsqueda." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Categoría</TableHead>
                  <TableHead>Precio</TableHead>
                  <TableHead>Costo</TableHead>
                  <TableHead>Precio distribuidor</TableHead>
                  <TableHead>Existencia</TableHead>
                  <TableHead>Estado</TableHead>
                  {canManage || canReceive ? <TableHead>Acciones</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell>
                      <Link href={`/panel/products/${product.id}`} className="font-medium hover:underline">
                        {product.name}
                      </Link>
                    </TableCell>
                    <TableCell>{product.sku}</TableCell>
                    <TableCell>{product.category.name}</TableCell>
                    <TableCell>${product.salePrice}</TableCell>
                    <TableCell>{product.unitCost ? `$${product.unitCost}` : "—"}</TableCell>
                    <TableCell>{product.distributorPrice ? `$${product.distributorPrice}` : "—"}</TableCell>
                    <TableCell>{freeStockLabel(product, stockByProductId)}</TableCell>
                    <TableCell>
                      <StatusBadge active={product.isActive} />
                    </TableCell>
                    {canManage || canReceive ? (
                      <TableCell className="flex flex-wrap gap-2">
                        {canReceive && product.productType === "STANDARD" && product.isActive ? (
                          <FinishedReceiptDialog
                            products={[product]}
                            product={product}
                            triggerVariant="outline"
                            triggerSize="sm"
                            showTriggerIcon={false}
                          />
                        ) : null}
                        {canManage ? (
                        <FormDialog
                          key={`${product.id}-${product.categoryId}-${product.salePrice}-${product.unitCost ?? ""}-${product.distributorPrice ?? ""}`}
                          triggerLabel="Editar"
                          title="Editar producto"
                          submitLabel="Guardar cambios"
                          triggerVariant="outline"
                          triggerSize="sm"
                          showTriggerIcon={false}
                          onSubmit={(form) => updateProduct(product, form)}
                        >
                          <Field label="Nombre">
                            <Input name="name" required maxLength={200} defaultValue={product.name} />
                          </Field>
                          <Field label="Descripción">
                            <Input name="description" maxLength={5000} defaultValue={product.description ?? ""} />
                          </Field>
                          <Field label="Categoría">
                            <CatalogSelect
                              name="categoryId"
                              required
                              defaultValue={product.categoryId}
                              options={categories
                                .filter((category) => category.isActive || category.id === product.categoryId)
                                .map((category) => ({ value: category.id, label: category.name }))}
                            />
                          </Field>
                          <Field label="Precio">
                            <Input
                              name="salePrice"
                              type="number"
                              min="0"
                              step="0.01"
                              required
                              defaultValue={product.salePrice}
                            />
                          </Field>
                          <Field label="Costo">
                            <Input
                              name="unitCost"
                              type="number"
                              min="0"
                              step="0.01"
                              defaultValue={product.unitCost ?? ""}
                            />
                          </Field>
                          {product.productType === "STANDARD" ? (
                            <Field label="Precio distribuidor">
                              <Input
                                name="distributorPrice"
                                type="number"
                                min="0"
                                step="0.01"
                                defaultValue={product.distributorPrice ?? ""}
                              />
                            </Field>
                          ) : null}
                        </FormDialog>
                        ) : null}
                      </TableCell>
                    ) : null}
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
