"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { mutate } from "../lib/api";

export type PrinterOption = { id: string; name: string; isActive: boolean };
export type MaterialOption = { id: string; name: string; isActive: boolean };

export type ProductionOrderDetail = {
  id: string;
  folio: string;
  orderFolio?: string;
  customerName?: string;
  status: string;
  canClose: boolean;
  lines: Array<{
    orderItemId: string;
    description: string;
    skuSnapshot: string | null;
    quantity: string;
    readyForDelivery: boolean;
    jobs: Array<{
      id: string;
      status: string;
      printerId: string | null;
      printerName?: string | null;
      estimatedHours: string | null;
      actualHours: string | null;
      effectiveHours: string;
      elapsedHours: string;
      replacesJobId: string | null;
      consumptions: Array<{ id: string; quantityG: string; totalCostSnapshot: string }>;
      qualityCheck: { result: string; observations: string | null; checkedAt: string } | null;
      events: Array<{ newStatus: string; occurredAt: string; notes: string | null }>;
    }>;
  }>;
};

export function ProductionDetailAdmin({
  order,
  printers,
  materials,
  canManage,
}: {
  order: ProductionOrderDetail;
  printers: PrinterOption[];
  materials: MaterialOption[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const activePrinters = useMemo(() => printers.filter((printer) => printer.isActive), [printers]);
  const activeMaterials = useMemo(() => materials.filter((material) => material.isActive), [materials]);

  async function run(path: string, method: string, body?: unknown) {
    setPending(true);
    setError(null);
    const result = await mutate(path, method, body);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  async function assign(event: FormEvent<HTMLFormElement>, jobId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(`/api/v1/production/jobs/${jobId}/assign`, "POST", { printerId: form.get("printerId") });
  }

  async function start(event: FormEvent<HTMLFormElement>, jobId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(`/api/v1/production/jobs/${jobId}/start`, "POST", {
      estimatedHours: form.get("estimatedHours"),
      materials: [{ materialId: form.get("materialId"), quantityG: form.get("quantityG") }],
      notes: String(form.get("notes") ?? "").trim() || null,
    });
  }

  async function finish(event: FormEvent<HTMLFormElement>, jobId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(`/api/v1/production/jobs/${jobId}/finish`, "POST", {
      actualHours: form.get("actualHours"),
      notes: String(form.get("notes") ?? "").trim() || null,
    });
  }

  async function quality(event: FormEvent<HTMLFormElement>, jobId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run("/api/v1/quality/checks", "POST", {
      productionJobId: jobId,
      result: form.get("result"),
      observations: String(form.get("observations") ?? "").trim() || null,
    });
  }

  return (
    <section className="stack">
      <header className="stack">
        <h1>{order.folio}</h1>
        <p>
          Pedido {order.orderFolio ?? "—"} — {order.customerName ?? "Cliente"} — {order.status}
        </p>
        {error ? <p className="banner error">{error}</p> : null}
        {canManage && order.canClose && order.status !== "CLOSED" ? (
          <button type="button" disabled={pending} onClick={() => run(`/api/v1/production/orders/${order.id}/close`, "POST", {})}>
            Cerrar orden
          </button>
        ) : null}
      </header>

      {order.lines.map((line) => (
        <article key={line.orderItemId} className="stack">
          <h2>
            {line.description} {line.skuSnapshot ? `(${line.skuSnapshot})` : ""} × {line.quantity}
          </h2>
          <p>{line.readyForDelivery ? "Listo para entrega" : "Pendiente de aprobación"}</p>
          {line.jobs.map((job) => (
            <div key={job.id} className="stack">
              <h3>
                Trabajo {job.id.slice(0, 8)} — {job.status}
                {job.replacesJobId ? " (reimpresión)" : ""}
              </h3>
              <p>
                Impresora: {job.printerName ?? "sin asignar"} · Estimado: {job.estimatedHours ?? "—"} h · Real:{" "}
                {job.actualHours ?? "—"} h · Efectivo: {job.effectiveHours} h · Transcurrido: {job.elapsedHours} h
              </p>
              {job.consumptions.length > 0 ? (
                <p>
                  Consumos:{" "}
                  {job.consumptions.map((item) => `${item.quantityG} g ($${item.totalCostSnapshot})`).join(", ")}
                </p>
              ) : null}
              {job.qualityCheck ? (
                <p>
                  Calidad: {job.qualityCheck.result}
                  {job.qualityCheck.observations ? ` — ${job.qualityCheck.observations}` : ""}
                </p>
              ) : null}

              {canManage && (job.status === "PENDING" || job.status === "SCHEDULED") ? (
                <form className="form grid" onSubmit={(event) => assign(event, job.id)}>
                  <label>
                    Impresora
                    <select name="printerId" required defaultValue={job.printerId ?? activePrinters[0]?.id}>
                      {activePrinters.map((printer) => (
                        <option key={printer.id} value={printer.id}>
                          {printer.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="submit" disabled={pending || activePrinters.length === 0}>
                    Asignar
                  </button>
                </form>
              ) : null}

              {canManage && job.status === "SCHEDULED" ? (
                <form className="form grid" onSubmit={(event) => start(event, job.id)}>
                  <label>
                    Horas estimadas
                    <input name="estimatedHours" required inputMode="decimal" />
                  </label>
                  <label>
                    Material
                    <select name="materialId" required defaultValue={activeMaterials[0]?.id}>
                      {activeMaterials.map((material) => (
                        <option key={material.id} value={material.id}>
                          {material.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Gramos
                    <input name="quantityG" required inputMode="decimal" />
                  </label>
                  <label>
                    Notas
                    <input name="notes" maxLength={2000} />
                  </label>
                  <button type="submit" disabled={pending || activeMaterials.length === 0}>
                    Iniciar y consumir
                  </button>
                </form>
              ) : null}

              {canManage && job.status === "IN_PRODUCTION" ? (
                <div className="stack">
                  <button type="button" disabled={pending} onClick={() => run(`/api/v1/production/jobs/${job.id}/pause`, "POST", {})}>
                    Pausar
                  </button>
                  <button type="button" disabled={pending} onClick={() => run(`/api/v1/production/jobs/${job.id}/fail`, "POST", { notes: "Falla de impresión" })}>
                    Fallar
                  </button>
                </div>
              ) : null}

              {canManage && job.status === "PAUSED" ? (
                <div className="stack">
                  <button type="button" disabled={pending} onClick={() => run(`/api/v1/production/jobs/${job.id}/resume`, "POST", {})}>
                    Reanudar
                  </button>
                  <button type="button" disabled={pending} onClick={() => run(`/api/v1/production/jobs/${job.id}/fail`, "POST", { notes: "Falla de impresión" })}>
                    Fallar
                  </button>
                </div>
              ) : null}

              {canManage && (job.status === "IN_PRODUCTION" || job.status === "PAUSED") ? (
                <form className="form grid" onSubmit={(event) => finish(event, job.id)}>
                  <label>
                    Horas reales
                    <input name="actualHours" required inputMode="decimal" />
                  </label>
                  <label>
                    Notas
                    <input name="notes" maxLength={2000} />
                  </label>
                  <button type="submit" disabled={pending}>
                    Terminar
                  </button>
                </form>
              ) : null}

              {canManage && (job.status === "PENDING" || job.status === "SCHEDULED") ? (
                <button type="button" disabled={pending} onClick={() => run(`/api/v1/production/jobs/${job.id}/cancel`, "POST", { notes: "Cancelado" })}>
                  Cancelar trabajo
                </button>
              ) : null}

              {canManage && job.status === "FINISHED" && !job.qualityCheck ? (
                <form className="form grid" onSubmit={(event) => quality(event, job.id)}>
                  <label>
                    Resultado
                    <select name="result" required defaultValue="APPROVED">
                      <option value="APPROVED">Aprobado</option>
                      <option value="REJECTED">Rechazado</option>
                    </select>
                  </label>
                  <label>
                    Observaciones
                    <input name="observations" maxLength={2000} />
                  </label>
                  <button type="submit" disabled={pending}>
                    Registrar calidad
                  </button>
                </form>
              ) : null}

              {canManage && (job.status === "FAILED" || job.qualityCheck?.result === "REJECTED") ? (
                <button type="button" disabled={pending} onClick={() => run(`/api/v1/production/jobs/${job.id}/reprint`, "POST", {})}>
                  Generar reimpresión
                </button>
              ) : null}

              <details>
                <summary>Historial</summary>
                <ul className="list">
                  {job.events.map((event) => (
                    <li key={`${event.occurredAt}-${event.newStatus}`}>
                      {event.occurredAt}: {event.newStatus}
                      {event.notes ? ` — ${event.notes}` : ""}
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          ))}
        </article>
      ))}
    </section>
  );
}
