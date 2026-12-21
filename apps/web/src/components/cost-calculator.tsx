"use client";

import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { CatalogSelect } from "@/components/catalog-select";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

type Option = { id: string; name: string };
type ProductOption = Option & { productType: string };
type VariantOption = Option & { productId: string };

type Calculation = {
  materialCost: string;
  electricityCost: string;
  maintenanceCost: string;
  depreciationCost: string;
  laborCost: string;
  additionalCost: string;
  totalCost: string;
  marginPercentage: string;
  suggestedPrice: string;
  settingsSnapshot: { marginSource?: string; unroundedSuggestedPrice?: string };
};

const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;

export function CostCalculator({
  products,
  variants,
  materials,
  printers,
  canSaveProfile,
  canUpdatePrice,
}: {
  products: ProductOption[];
  variants: VariantOption[];
  materials: Option[];
  printers: Option[];
  canSaveProfile: boolean;
  canUpdatePrice: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{
    calculation: Calculation;
    salePrice: string | null;
    productId: string;
    variantId: string;
  } | null>(null);
  const [productId, setProductId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [priceDialogOpen, setPriceDialogOpen] = useState(false);
  const [editablePrice, setEditablePrice] = useState("");
  const [editableCost, setEditableCost] = useState("");
  const [editableDistributorPrice, setEditableDistributorPrice] = useState("");
  const [pricePending, setPricePending] = useState(false);
  const rowKey = useRef(1);
  const [materialRows, setMaterialRows] = useState([{ key: "material-0", materialId: materials[0]?.id ?? "", weightG: "" }]);
  const [additions, setAdditions] = useState([{ key: "addition-0", description: "", amount: "" }]);
  const defaultPrinterId = printers.length === 1 ? printers[0].id : "";
  const visibleVariants = variants.filter((variant) => variant.productId === productId);
  const canApplyPrice = canUpdatePrice && Boolean(result?.productId || result?.variantId);

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const selectedVariantId = String(form.get("variantId") ?? "");
    const printerId = String(form.get("printerId") ?? "");
    setVariantId(selectedVariantId);
    setPending(true);
    const response = await mutate<{ calculation: Calculation; salePrice: string | null }>("/api/v1/costs/calculations", "POST", {
      productId: productId || null,
      variantId: selectedVariantId || null,
      printerId: printerId || null,
      printHours: form.get("printHours"),
      laborHours: form.get("laborHours"),
      materials: materialRows.filter((row) => row.materialId && row.weightG),
      additionalItems: additions.filter((item) => item.description && item.amount),
      saveProfile: canSaveProfile && (productId !== "" || selectedVariantId !== ""),
    });
    setPending(false);
    if (!notifyResult(response, "Precio calculado.")) return;
    if (!response.payload) {
      toast.error("La respuesta no incluyó el cálculo.");
      return;
    }
    setResult({
      ...response.payload,
      productId,
      variantId: selectedVariantId,
    });
  }

  const updatesUnitCost = Boolean(result?.productId) && !result?.variantId;
  const offersDistributorPrice = products.some(
    (product) => product.id === result?.productId && product.productType === "STANDARD",
  );

  function openPriceDialog() {
    if (!result) return;
    setEditablePrice(result.calculation.suggestedPrice);
    setEditableCost(result.calculation.totalCost);
    setEditableDistributorPrice(result.calculation.suggestedPrice);
    setPriceDialogOpen(true);
  }

  async function confirmPriceUpdate() {
    if (!result || !canApplyPrice || !result.productId) return;
    const nextPrice = editablePrice.trim();
    if (!MONEY_PATTERN.test(nextPrice)) {
      toast.error("El precio debe ser un número mayor o igual a 0 con hasta 2 decimales.");
      return;
    }
    const nextCost = editableCost.trim();
    if (updatesUnitCost && nextCost !== "" && !MONEY_PATTERN.test(nextCost)) {
      toast.error("El costo debe ser un número mayor o igual a 0 con hasta 2 decimales.");
      return;
    }
    const nextDistributorPrice = editableDistributorPrice.trim();
    if (offersDistributorPrice && nextDistributorPrice !== "" && !MONEY_PATTERN.test(nextDistributorPrice)) {
      toast.error("El precio distribuidor debe ser un número mayor o igual a 0 con hasta 2 decimales.");
      return;
    }
    setPricePending(true);
    const endpoint = result.variantId
      ? `/api/v1/products/${result.productId}/variants/${result.variantId}`
      : `/api/v1/products/${result.productId}`;
    const response = await mutate(
      endpoint,
      "PATCH",
      {
        salePrice: nextPrice,
        ...(updatesUnitCost ? { unitCost: nextCost === "" ? null : nextCost } : {}),
        ...(offersDistributorPrice ? { distributorPrice: nextDistributorPrice === "" ? null : nextDistributorPrice } : {}),
      },
    );
    setPricePending(false);
    const updatedLabel = updatesUnitCost ? "Precio y costo actualizados." : "Precio de venta actualizado.";
    if (!notifyResult(response, offersDistributorPrice ? "Precios actualizados." : updatedLabel)) {
      return;
    }
    setResult({ ...result, salePrice: nextPrice });
    setPriceDialogOpen(false);
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Calcular precio"
        description="El cálculo usa el FIFO y la tarifa vigente. El precio sugerido se guarda en el perfil; el precio de venta, el precio distribuidor y el costo unitario solo cambian si confirmas la actualización."
      />

      <Card>
        <CardHeader>
          <CardTitle>Datos del trabajo</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4" onSubmit={calculate}>
            <Field label="Producto">
              <CatalogSelect
                name="productId"
                value={productId}
                onValueChange={(next) => {
                  setProductId(next);
                  setVariantId("");
                  setResult(null);
                  setPriceDialogOpen(false);
                }}
                options={[
                  { value: "", label: "Sin catálogo" },
                  ...products.map((product) => ({ value: product.id, label: product.name })),
                ]}
              />
            </Field>
            <Field label="Variante">
              <CatalogSelect
                name="variantId"
                value={variantId}
                onValueChange={(next) => {
                  setVariantId(next);
                  setResult(null);
                  setPriceDialogOpen(false);
                }}
                options={[
                  { value: "", label: "Producto completo" },
                  ...visibleVariants.map((variant) => ({ value: variant.id, label: variant.name })),
                ]}
              />
            </Field>
            <Field label="Impresora">
              <CatalogSelect
                name="printerId"
                defaultValue={defaultPrinterId}
                options={[
                  { value: "", label: "Sin impresora" },
                  ...printers.map((printer) => ({ value: printer.id, label: printer.name })),
                ]}
              />
            </Field>
            <Field label="Horas de impresión">
              <Input name="printHours" type="number" min="0" step="0.0001" defaultValue="0" required />
            </Field>
            <Field label="Horas de trabajo manual">
              <Input name="laborHours" type="number" min="0" step="0.0001" defaultValue="0" required />
            </Field>
            {materialRows.map((row) => (
              <div key={row.key} className="grid gap-4 rounded-lg border p-4">
                <Field label="Material">
                  <CatalogSelect
                    value={row.materialId}
                    onValueChange={(materialId) => {
                      setMaterialRows(
                        materialRows.map((item) => (item.key === row.key ? { ...item, materialId } : item)),
                      );
                    }}
                    options={materials.map((material) => ({ value: material.id, label: material.name }))}
                  />
                </Field>
                <Field label="Gramos">
                  <Input
                    type="number"
                    min="0.0001"
                    step="0.0001"
                    value={row.weightG}
                    onChange={(event) => {
                      setMaterialRows(
                        materialRows.map((item) =>
                          item.key === row.key ? { ...item, weightG: event.target.value } : item,
                        ),
                      );
                    }}
                  />
                </Field>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setMaterialRows(materialRows.filter((item) => item.key !== row.key))}
                >
                  Eliminar material
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const key = `material-${rowKey.current}`;
                rowKey.current += 1;
                setMaterialRows([...materialRows, { key, materialId: materials[0]?.id ?? "", weightG: "" }]);
              }}
            >
              Agregar material
            </Button>
            {additions.map((item) => (
              <div key={item.key} className="grid gap-4 rounded-lg border p-4">
                <Field label="Costo adicional">
                  <Input
                    value={item.description}
                    maxLength={200}
                    onChange={(event) => {
                      setAdditions(
                        additions.map((entry) =>
                          entry.key === item.key ? { ...entry, description: event.target.value } : entry,
                        ),
                      );
                    }}
                  />
                </Field>
                <Field label="Importe">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.amount}
                    onChange={(event) => {
                      setAdditions(
                        additions.map((entry) =>
                          entry.key === item.key ? { ...entry, amount: event.target.value } : entry,
                        ),
                      );
                    }}
                  />
                </Field>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAdditions(additions.filter((entry) => entry.key !== item.key))}
                >
                  Eliminar costo
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const key = `addition-${rowKey.current}`;
                rowKey.current += 1;
                setAdditions([...additions, { key, description: "", amount: "" }]);
              }}
            >
              Agregar costo
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Calculando…" : "Calcular precio sugerido"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {result ? (
        <Card>
          <CardHeader>
            <CardTitle>Precio sugerido ${result.calculation.suggestedPrice}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm text-muted-foreground">
            <p>
              Material ${result.calculation.materialCost} · energía ${result.calculation.electricityCost} ·
              mantenimiento ${result.calculation.maintenanceCost} · depreciación ${result.calculation.depreciationCost}{" "}
              · mano de obra ${result.calculation.laborCost} · adicionales ${result.calculation.additionalCost}
            </p>
            <p>
              Costo total ${result.calculation.totalCost} · margen {result.calculation.marginPercentage}% (
              {result.calculation.settingsSnapshot.marginSource}) · sin redondear{" "}
              {result.calculation.settingsSnapshot.unroundedSuggestedPrice}
              {result.salePrice ? ` · precio de venta vigente $${result.salePrice}` : ""}
            </p>
            {canApplyPrice ? (
              <div>
                <Button type="button" onClick={openPriceDialog}>
                  {result.variantId ? "Actualizar precio de venta" : "Actualizar precio y costo"}
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Dialog open={priceDialogOpen} onOpenChange={setPriceDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{updatesUnitCost ? "Actualizar precio y costo" : "Actualizar precio de venta"}</DialogTitle>
            <DialogDescription>
              {updatesUnitCost
                ? "El nuevo precio y el costo unitario aplican al producto a partir de hoy. No modifican cotizaciones ni pedidos ya creados."
                : "El nuevo precio aplica a partir de hoy. No modifica cotizaciones ni pedidos ya creados."}
              {offersDistributorPrice ? " El precio distribuidor propuesto es el precio sugerido." : ""}
            </DialogDescription>
          </DialogHeader>
          <Field label="Nuevo precio de venta">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={editablePrice}
              onChange={(event) => setEditablePrice(event.target.value)}
            />
          </Field>
          {offersDistributorPrice ? (
            <Field label="Nuevo precio distribuidor" hint="Vacío = sin precio distribuidor.">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={editableDistributorPrice}
                onChange={(event) => setEditableDistributorPrice(event.target.value)}
              />
            </Field>
          ) : null}
          {updatesUnitCost ? (
            <Field label="Nuevo costo unitario">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={editableCost}
                onChange={(event) => setEditableCost(event.target.value)}
              />
            </Field>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPriceDialogOpen(false)} disabled={pricePending}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void confirmPriceUpdate()} disabled={pricePending}>
              {pricePending ? "Actualizando…" : "Confirmar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
