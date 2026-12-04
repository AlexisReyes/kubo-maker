"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mutate } from "../lib/api";

type Settings = {
  id: string;
  electricityPriceKwh: string;
  laborRateHour: string;
  globalWastePercentage: string;
  defaultMargin: string;
  roundingMode: string;
  effectiveFrom: string;
};

type Margin = {
  id: string;
  scopeType: string;
  label: string;
  marginPercentage: string;
  effectiveFrom: string;
};

type Option = { id: string; name: string };

const roundingLabel: Record<string, string> = {
  INTEGER: "Pesos enteros",
  MULTIPLE_OF_5: "Múltiplos de 5",
  MULTIPLE_OF_10: "Múltiplos de 10",
};

export function CostsAdmin({
  current,
  history,
  margins,
  categories,
  products,
  variants,
  canManage,
}: {
  current: Settings | null;
  history: Settings[];
  margins: Margin[];
  categories: Option[];
  products: Option[];
  variants: Option[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [scope, setScope] = useState("CATEGORY");

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const result = await mutate("/api/v1/costs/settings", "POST", {
      electricityPriceKwh: form.get("electricityPriceKwh"),
      laborRateHour: form.get("laborRateHour"),
      globalWastePercentage: form.get("globalWastePercentage"),
      defaultMargin: form.get("defaultMargin"),
      roundingMode: form.get("roundingMode"),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  async function saveMargin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const scopeId = String(form.get("scopeId") ?? "");
    const body =
      scope === "PRODUCT"
        ? { scopeType: "PRODUCT", productId: scopeId, marginPercentage: form.get("marginPercentage") }
        : scope === "VARIANT"
          ? { scopeType: "VARIANT", variantId: scopeId, marginPercentage: form.get("marginPercentage") }
          : { scopeType: "CATEGORY", categoryId: scopeId, marginPercentage: form.get("marginPercentage") };
    setPending(true);
    setError(null);
    const result = await mutate("/api/v1/costs/margins", "POST", body);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    formElement.reset();
    router.refresh();
  }

  const options = scope === "PRODUCT" ? products : scope === "VARIANT" ? variants : categories;

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      <div className="banner">
        {current ? (
          <p>
            Vigente desde {new Date(current.effectiveFrom).toLocaleString("es-MX")}: energía $
            {current.electricityPriceKwh}/kWh · mano de obra ${current.laborRateHour}/h · desperdicio{" "}
            {current.globalWastePercentage}% · margen {current.defaultMargin}% ·{" "}
            {roundingLabel[current.roundingMode] ?? current.roundingMode}
          </p>
        ) : (
          <p>Todavía no hay una configuración de costos.</p>
        )}
      </div>
      {canManage ? (
        <form className="form grid" onSubmit={saveSettings}>
          <h2>Nueva configuración</h2>
          <p className="meta">No modifica cálculos anteriores. El precio de venta del catálogo tampoco cambia.</p>
          <label>
            Energía ($/kWh)
            <input name="electricityPriceKwh" type="number" min="0" step="0.0001" required defaultValue={current?.electricityPriceKwh} />
          </label>
          <label>
            Mano de obra ($/h)
            <input name="laborRateHour" type="number" min="0" step="0.0001" required defaultValue={current?.laborRateHour} />
          </label>
          <label>
            Desperdicio global %
            <input name="globalWastePercentage" type="number" min="0" step="0.0001" required defaultValue={current?.globalWastePercentage ?? "0"} />
          </label>
          <label>
            Margen objetivo %
            <input name="defaultMargin" type="number" min="0" max="99.9999" step="0.0001" required defaultValue={current?.defaultMargin} />
          </label>
          <label>
            Redondeo
            <select name="roundingMode" defaultValue={current?.roundingMode ?? "INTEGER"}>
              <option value="INTEGER">Pesos enteros</option>
              <option value="MULTIPLE_OF_5">Múltiplos de 5</option>
              <option value="MULTIPLE_OF_10">Múltiplos de 10</option>
            </select>
          </label>
          <button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Publicar configuración"}
          </button>
        </form>
      ) : null}

      {canManage ? (
        <form className="form grid" onSubmit={saveMargin}>
          <h2>Margen específico</h2>
          <label>
            Alcance
            <select name="scopeType" value={scope} onChange={(event) => setScope(event.target.value)}>
              <option value="CATEGORY">Categoría</option>
              <option value="PRODUCT">Producto</option>
              <option value="VARIANT">Variante</option>
            </select>
          </label>
          <label>
            Registro
            <select name="scopeId" required>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Margen %
            <input name="marginPercentage" type="number" min="0" max="99.9999" step="0.0001" required />
          </label>
          <button type="submit" disabled={pending || options.length === 0}>
            Guardar margen
          </button>
        </form>
      ) : null}

      <h2>Márgenes</h2>
      {margins.length === 0 ? <p className="empty">Sin márgenes específicos.</p> : null}
      {margins.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Alcance</th>
                <th>Registro</th>
                <th>Margen</th>
                <th>Desde</th>
              </tr>
            </thead>
            <tbody>
              {margins.map((margin) => (
                <tr key={margin.id}>
                  <td>{margin.scopeType}</td>
                  <td>{margin.label}</td>
                  <td>{margin.marginPercentage}%</td>
                  <td>{new Date(margin.effectiveFrom).toLocaleString("es-MX")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <h2>Historial de configuración</h2>
      {history.length === 0 ? <p className="empty">Sin historial.</p> : null}
      {history.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Desde</th>
                <th>$/kWh</th>
                <th>Mano de obra</th>
                <th>Desperdicio</th>
                <th>Margen</th>
                <th>Redondeo</th>
              </tr>
            </thead>
            <tbody>
              {history.map((item) => (
                <tr key={item.id}>
                  <td>{new Date(item.effectiveFrom).toLocaleString("es-MX")}</td>
                  <td>{item.electricityPriceKwh}</td>
                  <td>{item.laborRateHour}</td>
                  <td>{item.globalWastePercentage}%</td>
                  <td>{item.defaultMargin}%</td>
                  <td>{roundingLabel[item.roundingMode] ?? item.roundingMode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
