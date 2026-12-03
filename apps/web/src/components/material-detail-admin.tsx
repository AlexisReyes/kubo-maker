"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { mutate } from "../lib/api";

type Lot = {
  id: string;
  lotCode: string | null;
  initialWeightG: string;
  remainingWeightG: string;
  purchaseCost: string;
  unitCostPerGram: string;
  receivedAt: string;
};

type Movement = {
  id: string;
  movementType: string;
  quantityG: string;
  notes: string | null;
  createdAt: string;
};

export type MaterialDetail = {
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
    nextFifoCostPerGram: string | null;
  };
  lots: Lot[];
  movements: Movement[];
};

const movementLabel: Record<string, string> = {
  PURCHASE: "Entrada",
  CONSUMPTION: "Consumo",
  ADJUSTMENT_IN: "Ajuste de entrada",
  ADJUSTMENT_OUT: "Ajuste de salida",
};

export function MaterialDetailAdmin({ material, canManage }: { material: MaterialDetail; canManage: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(path: string, body: unknown, form?: HTMLFormElement) {
    if (!canManage) return;
    setPending(true);
    setError(null);
    const result = await mutate(path, "POST", body);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    form?.reset();
    router.refresh();
  }

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      <div className="banner">
        <p>
          <strong>{material.name}</strong> · {material.materialType}
          {material.color ? ` · ${material.color}` : ""}
        </p>
        <p className="meta">
          {material.stock.remainingGrams} g · valor ${material.stock.inventoryValue} · costo promedio{" "}
          {material.stock.costPerGram ? `$${material.stock.costPerGram}/g` : "sin existencia"} · siguiente FIFO{" "}
          {material.stock.nextFifoCostPerGram ? `$${material.stock.nextFifoCostPerGram}/g` : "—"}
        </p>
        {canManage ? (
          <button
            type="button"
            className="secondary"
            onClick={() =>
              void mutate(`/api/v1/materials/${material.id}/active`, "PATCH", { isActive: !material.isActive }).then(
                (result) => {
                  if (!result.ok) setError(result.error);
                  else router.refresh();
                },
              )
            }
          >
            {material.isActive ? "Desactivar" : "Activar"}
          </button>
        ) : null}
      </div>

      <h2>Bobinas</h2>
      {material.lots.length === 0 ? <p className="empty">Sin bobinas.</p> : null}
      {material.lots.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Inicial</th>
                <th>Restante</th>
                <th>Costo</th>
                <th>$/g</th>
                <th>Recibida</th>
              </tr>
            </thead>
            <tbody>
              {material.lots.map((lot) => (
                <tr key={lot.id}>
                  <td>{lot.lotCode ?? "—"}</td>
                  <td>{lot.initialWeightG} g</td>
                  <td>{lot.remainingWeightG} g</td>
                  <td>${lot.purchaseCost}</td>
                  <td>${lot.unitCostPerGram}</td>
                  <td>{new Date(lot.receivedAt).toLocaleDateString("es-MX")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {canManage && material.isActive ? (
        <form
          className="form grid"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            void submit(`/api/v1/materials/${material.id}/lots`, {
              lotCode: data.get("lotCode") || null,
              initialWeightG: data.get("initialWeightG"),
              purchaseCost: data.get("purchaseCost"),
              receivedAt: data.get("receivedAt") || null,
            }, form);
          }}
        >
          <h2>Entrada de bobina</h2>
          <label>
            Código
            <input name="lotCode" maxLength={100} />
          </label>
          <label>
            Peso (g)
            <input name="initialWeightG" type="number" min="0.0001" step="0.0001" required />
          </label>
          <label>
            Costo de compra
            <input name="purchaseCost" type="number" min="0" step="0.01" required />
          </label>
          <label>
            Recibida
            <input name="receivedAt" type="datetime-local" />
          </label>
          <button type="submit" disabled={pending}>
            Registrar entrada
          </button>
        </form>
      ) : null}

      {canManage && material.isActive ? (
        <form
          className="form grid"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            void submit("/api/v1/inventory/consumptions", {
              materialId: material.id,
              quantityG: data.get("quantityG"),
              notes: data.get("notes") || null,
              referenceType: "manual",
            }, form);
          }}
        >
          <h2>Consumo FIFO</h2>
          <label>
            Gramos
            <input name="quantityG" type="number" min="0.0001" step="0.0001" required />
          </label>
          <label>
            Notas
            <input name="notes" maxLength={2000} />
          </label>
          <button type="submit" disabled={pending}>
            Consumir
          </button>
        </form>
      ) : null}

      {canManage && material.lots.length > 0 ? (
        <form
          className="form grid"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            void submit("/api/v1/inventory/adjustments", {
              lotId: data.get("lotId"),
              direction: data.get("direction"),
              quantityG: data.get("quantityG"),
              notes: data.get("notes") || null,
            }, form);
          }}
        >
          <h2>Ajuste</h2>
          <label>
            Bobina
            <select name="lotId" required defaultValue={material.lots[0]?.id}>
              {material.lots.map((lot) => (
                <option key={lot.id} value={lot.id}>
                  {lot.lotCode ?? lot.id.slice(0, 8)} · {lot.remainingWeightG} g
                </option>
              ))}
            </select>
          </label>
          <label>
            Dirección
            <select name="direction" defaultValue="out">
              <option value="out">Salida</option>
              <option value="in">Entrada</option>
            </select>
          </label>
          <label>
            Gramos
            <input name="quantityG" type="number" min="0.0001" step="0.0001" required />
          </label>
          <label>
            Notas
            <input name="notes" maxLength={2000} />
          </label>
          <button type="submit" disabled={pending}>
            Ajustar
          </button>
        </form>
      ) : null}

      <h2>Movimientos</h2>
      {material.movements.length === 0 ? <p className="empty">Sin movimientos.</p> : null}
      {material.movements.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Gramos</th>
                <th>Notas</th>
              </tr>
            </thead>
            <tbody>
              {material.movements.map((movement) => (
                <tr key={movement.id}>
                  <td>{new Date(movement.createdAt).toLocaleString("es-MX")}</td>
                  <td>{movementLabel[movement.movementType] ?? movement.movementType}</td>
                  <td>{movement.quantityG}</td>
                  <td>{movement.notes ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
