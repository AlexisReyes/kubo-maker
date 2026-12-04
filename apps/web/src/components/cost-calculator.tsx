"use client";

import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Field, SelectControl } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

type Option = { id: string; name: string };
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

export function CostCalculator({
  products,
  variants,
  materials,
  printers,
  canSaveProfile,
}: {
  products: Option[];
  variants: VariantOption[];
  materials: Option[];
  printers: Option[];
  canSaveProfile: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ calculation: Calculation; salePrice: string | null } | null>(null);
  const [productId, setProductId] = useState("");
  const rowKey = useRef(1);
  const [materialRows, setMaterialRows] = useState([{ key: "material-0", materialId: materials[0]?.id ?? "", weightG: "" }]);
  const [additions, setAdditions] = useState([{ key: "addition-0", description: "", amount: "" }]);
  const visibleVariants = variants.filter((variant) => variant.productId === productId);

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const variantId = String(form.get("variantId") ?? "");
    const printerId = String(form.get("printerId") ?? "");
    setPending(true);
    const response = await mutate<{ calculation: Calculation; salePrice: string | null }>("/api/v1/costs/calculations", "POST", {
      productId: productId || null,
      variantId: variantId || null,
      printerId: printerId || null,
      printHours: form.get("printHours"),
      laborHours: form.get("laborHours"),
      materials: materialRows.filter((row) => row.materialId && row.weightG),
      additionalItems: additions.filter((item) => item.description && item.amount),
      saveProfile: canSaveProfile && (productId !== "" || variantId !== ""),
    });
    setPending(false);
    if (!notifyResult(response, "Precio calculado.")) return;
    if (!response.payload) {
      toast.error("La respuesta no incluyó el cálculo.");
      return;
    }
    setResult(response.payload);
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Calcular precio"
        description="El cálculo usa el FIFO y la tarifa vigente. Guardar el precio sugerido no cambia el precio de venta."
      />

      <Card>
        <CardHeader>
          <CardTitle>Datos del trabajo</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4" onSubmit={calculate}>
            <Field label="Producto">
              <SelectControl name="productId" value={productId} onChange={(event) => setProductId(event.target.value)}>
                <option value="">Sin catálogo</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </SelectControl>
            </Field>
            <Field label="Variante">
              <SelectControl name="variantId" defaultValue="">
                <option value="">Producto completo</option>
                {visibleVariants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.name}
                  </option>
                ))}
              </SelectControl>
            </Field>
            <Field label="Impresora">
              <SelectControl name="printerId" defaultValue="">
                <option value="">Sin impresora</option>
                {printers.map((printer) => (
                  <option key={printer.id} value={printer.id}>
                    {printer.name}
                  </option>
                ))}
              </SelectControl>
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
                  <SelectControl
                    value={row.materialId}
                    onChange={(event) => {
                      setMaterialRows(
                        materialRows.map((item) =>
                          item.key === row.key ? { ...item, materialId: event.target.value } : item,
                        ),
                      );
                    }}
                  >
                    {materials.map((material) => (
                      <option key={material.id} value={material.id}>
                        {material.name}
                      </option>
                    ))}
                  </SelectControl>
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
          <CardContent className="grid gap-2 text-sm text-muted-foreground">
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
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}