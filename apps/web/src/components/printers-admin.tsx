"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mutate } from "../lib/api";

export type PrinterRow = {
  id: string;
  name: string;
  model: string | null;
  powerKw: string;
  acquisitionCost: string | null;
  residualValue: string | null;
  usefulLifeHours: string | null;
  maintenanceCostPerHour: string | null;
  depreciationPerHour: string | null;
  isActive: boolean;
};

export function PrintersAdmin({ printers, canManage }: { printers: PrinterRow[]; canManage: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function createPrinter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const optional = (name: string) => {
      const value = String(form.get(name) ?? "").trim();
      return value === "" ? null : value;
    };
    setPending(true);
    setError(null);
    const result = await mutate("/api/v1/costs/printers", "POST", {
      name: form.get("name"),
      model: optional("model"),
      powerKw: form.get("powerKw"),
      acquisitionCost: optional("acquisitionCost"),
      residualValue: optional("residualValue"),
      usefulLifeHours: optional("usefulLifeHours"),
      maintenanceCostPerHour: optional("maintenanceCostPerHour"),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    formElement.reset();
    router.refresh();
  }

  async function setActive(printer: PrinterRow) {
    const result = await mutate(`/api/v1/costs/printers/${printer.id}/active`, "PATCH", {
      isActive: !printer.isActive,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <section className="stack">
      {error ? <p className="banner error">{error}</p> : null}
      {canManage ? (
        <form className="form grid" onSubmit={createPrinter}>
          <h2>Nueva impresora</h2>
          <label>
            Nombre
            <input name="name" required maxLength={100} />
          </label>
          <label>
            Modelo
            <input name="model" maxLength={100} />
          </label>
          <label>
            Potencia (kW)
            <input name="powerKw" type="number" min="0.0001" step="0.0001" required />
          </label>
          <label>
            Costo de adquisición
            <input name="acquisitionCost" type="number" min="0" step="0.01" />
          </label>
          <label>
            Valor residual
            <input name="residualValue" type="number" min="0" step="0.01" />
          </label>
          <label>
            Vida útil (horas)
            <input name="usefulLifeHours" type="number" min="0.01" step="0.01" />
          </label>
          <label>
            Mantenimiento por hora
            <input name="maintenanceCostPerHour" type="number" min="0" step="0.0001" />
          </label>
          <button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Crear impresora"}
          </button>
        </form>
      ) : null}
      {printers.length === 0 ? <p className="empty">Sin impresoras.</p> : null}
      {printers.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Impresora</th>
                <th>kW</th>
                <th>Mantenimiento/h</th>
                <th>Depreciación/h</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {printers.map((printer) => (
                <tr key={printer.id}>
                  <td>
                    {printer.name}
                    <span className="meta">{printer.model ?? "Sin modelo"}</span>
                  </td>
                  <td>{printer.powerKw}</td>
                  <td>{printer.maintenanceCostPerHour ? `$${printer.maintenanceCostPerHour}` : "—"}</td>
                  <td>{printer.depreciationPerHour ? `$${printer.depreciationPerHour}` : "—"}</td>
                  <td>
                    {printer.isActive ? "Activa" : "Inactiva"}
                    {canManage ? (
                      <button type="button" className="secondary" onClick={() => void setActive(printer)}>
                        {printer.isActive ? "Desactivar" : "Activar"}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
