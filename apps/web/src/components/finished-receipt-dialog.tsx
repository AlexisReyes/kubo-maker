"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CatalogSelect } from "@/components/catalog-select";
import { Field } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { Input } from "@/components/ui/input";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

export type ReceiptProduct = {
  id: string;
  name: string;
  sku: string;
  productType: string;
  isActive: boolean;
  variants?: Array<{ id: string; name: string; sku: string; isActive: boolean }>;
};

export function FinishedReceiptDialog({
  products,
  product,
  triggerLabel = "Registrar entrada",
  triggerVariant = "default",
  triggerSize = "default",
  showTriggerIcon = true,
}: {
  products: ReceiptProduct[];
  product?: ReceiptProduct;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline";
  triggerSize?: "default" | "sm";
  showTriggerIcon?: boolean;
}) {
  const router = useRouter();
  const stockable = useMemo(
    () => products.filter((item) => item.productType === "STANDARD" && item.isActive),
    [products],
  );
  const [productId, setProductId] = useState(product?.id ?? stockable[0]?.id ?? "");
  const selected = stockable.find((item) => item.id === (product?.id ?? productId)) ?? product;
  const variants = (selected?.variants ?? []).filter((variant) => variant.isActive);

  async function submit(form: FormData) {
    const variantId = String(form.get("variantId") ?? "");
    const result = await mutate("/api/v1/finished-inventory/receipts", "POST", {
      productId: product?.id ?? form.get("productId"),
      variantId: variantId || null,
      quantity: form.get("quantity"),
      notes: form.get("notes") || null,
    });
    if (!notifyResult(result, "Entrada registrada.")) return false;
    router.refresh();
    return true;
  }

  if (!product && stockable.length === 0) return null;

  return (
    <FormDialog
      triggerLabel={triggerLabel}
      title="Registrar entrada"
      description="Suma existencia libre de un producto Propio y descuenta el material del perfil de costo."
      submitLabel="Registrar entrada"
      triggerVariant={triggerVariant}
      triggerSize={triggerSize}
      showTriggerIcon={showTriggerIcon}
      onSubmit={submit}
    >
      {product ? (
        <Field label="Producto">
          <Input value={`${product.name} · ${product.sku}`} readOnly />
        </Field>
      ) : (
        <Field label="Producto">
          <CatalogSelect
            name="productId"
            required
            value={productId}
            onValueChange={setProductId}
            options={stockable.map((item) => ({ value: item.id, label: `${item.name} · ${item.sku}` }))}
          />
        </Field>
      )}
      {variants.length > 0 ? (
        <Field label="Variante">
          <CatalogSelect
            key={selected?.id ?? "base"}
            name="variantId"
            defaultValue=""
            options={[
              { value: "", label: "Producto base" },
              ...variants.map((variant) => ({ value: variant.id, label: `${variant.name} · ${variant.sku}` })),
            ]}
          />
        </Field>
      ) : null}
      <Field label="Cantidad">
        <Input name="quantity" type="number" min="1" step="1" required />
      </Field>
      <Field label="Notas">
        <Input name="notes" maxLength={2000} />
      </Field>
    </FormDialog>
  );
}
