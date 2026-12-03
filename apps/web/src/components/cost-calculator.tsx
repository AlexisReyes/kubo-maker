"use client";

import { useRef, useState, type FormEvent } from "react";
import { mutate } from "../lib/api";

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
  const [error, setError] = useState<string | null>(null);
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
    setError(null);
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
    if (!response.ok || !response.payload) {
      setError(response.error);
      return;
    }
    setResult(response.payload);
  }

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      <form className="form grid" onSubmit={calculate}>
        <h2>Datos del trabajo</h2>
        <label>
          Producto
          <select name="productId" value={productId} onChange={(event) => setProductId(event.target.value)}>
            <option value="">Sin catálogo</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Variante
          <select name="variantId" defaultValue="">
            <option value="">Producto completo</option>
            {visibleVariants.map((variant) => (
              <option key={variant.id} value={variant.id}>
                {variant.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Impresora
          <select name="printerId" defaultValue="">
            <option value="">Sin impresora</option>
            {printers.map((printer) => (
              <option key={printer.id} value={printer.id}>
                {printer.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Horas de impresión
          <input name="printHours" type="number" min="0" step="0.0001" defaultValue="0" required />
        </label>
        <label>
          Horas de trabajo manual
          <input name="laborHours" type="number" min="0" step="0.0001" defaultValue="0" required />
        </label>
        {materialRows.map((row) => (
          <div key={row.key} className="form grid">
            <label>
              Material
              <select
                value={row.materialId}
                onChange={(event) => {
                  setMaterialRows(materialRows.map((item) => (item.key === row.key ? { ...item, materialId: event.target.value } : item)));
                }}
              >
                {materials.map((material) => (
                  <option key={material.id} value={material.id}>
                    {material.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Gramos
              <input
                type="number"
                min="0.0001"
                step="0.0001"
                value={row.weightG}
                onChange={(event) => {
                  setMaterialRows(materialRows.map((item) => (item.key === row.key ? { ...item, weightG: event.target.value } : item)));
                }}
              />
            </label>
          </div>
        ))}
        <button
          type="button"
          className="secondary"
          onClick={() => {
            const key = `material-${rowKey.current}`;
            rowKey.current += 1;
            setMaterialRows([...materialRows, { key, materialId: materials[0]?.id ?? "", weightG: "" }]);
          }}
        >
          Agregar material
        </button>
        {additions.map((item) => (
          <div key={item.key} className="form grid">
            <label>
              Costo adicional
              <input
                value={item.description}
                maxLength={200}
                onChange={(event) => {
                  setAdditions(additions.map((entry) => (entry.key === item.key ? { ...entry, description: event.target.value } : entry)));
                }}
              />
            </label>
            <label>
              Importe
              <input
                type="number"
                min="0"
                step="0.01"
                value={item.amount}
                onChange={(event) => {
                  setAdditions(additions.map((entry) => (entry.key === item.key ? { ...entry, amount: event.target.value } : entry)));
                }}
              />
            </label>
          </div>
        ))}
        <button
          type="button"
          className="secondary"
          onClick={() => {
            const key = `addition-${rowKey.current}`;
            rowKey.current += 1;
            setAdditions([...additions, { key, description: "", amount: "" }]);
          }}
        >
          Agregar costo
        </button>
        <button type="submit" disabled={pending}>
          {pending ? "Calculando…" : "Calcular precio sugerido"}
        </button>
      </form>
      {result ? (
        <div className="banner">
          <p>
            <strong>Precio sugerido ${result.calculation.suggestedPrice}</strong>
          </p>
          <p className="meta">
            Material ${result.calculation.materialCost} · energía ${result.calculation.electricityCost} · mantenimiento $
            {result.calculation.maintenanceCost} · depreciación ${result.calculation.depreciationCost} · mano de obra $
            {result.calculation.laborCost} · adicionales ${result.calculation.additionalCost}
          </p>
          <p className="meta">
            Costo total ${result.calculation.totalCost} · margen {result.calculation.marginPercentage}% (
            {result.calculation.settingsSnapshot.marginSource}) · sin redondear{" "}
            {result.calculation.settingsSnapshot.unroundedSuggestedPrice}
            {result.salePrice ? ` · precio de venta vigente $${result.salePrice}` : ""}
          </p>
        </div>
      ) : null}
    </section>
  );
}
