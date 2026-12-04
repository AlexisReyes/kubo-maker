"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { Field, SelectControl } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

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

type Job = ProductionOrderDetail["lines"][number]["jobs"][number];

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
  const [pending, setPending] = useState(false);
  const activePrinters = useMemo(() => printers.filter((printer) => printer.isActive), [printers]);
  const activeMaterials = useMemo(() => materials.filter((material) => material.isActive), [materials]);

  async function run(path: string, method: string, successMessage: string, body?: unknown) {
    if (!canManage) return;
    setPending(true);
    const result = await mutate(path, method, body);
    setPending(false);
    if (!notifyResult(result, successMessage)) return;
    router.refresh();
  }

  async function assign(event: FormEvent<HTMLFormElement>, jobId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(`/api/v1/production/jobs/${jobId}/assign`, "POST", "Impresora asignada.", {
      printerId: form.get("printerId"),
    });
  }

  async function start(event: FormEvent<HTMLFormElement>, jobId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(`/api/v1/production/jobs/${jobId}/start`, "POST", "Trabajo iniciado.", {
      estimatedHours: form.get("estimatedHours"),
      materials: [{ materialId: form.get("materialId"), quantityG: form.get("quantityG") }],
      notes: String(form.get("notes") ?? "").trim() || null,
    });
  }

  async function finish(event: FormEvent<HTMLFormElement>, jobId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(`/api/v1/production/jobs/${jobId}/finish`, "POST", "Trabajo terminado.", {
      actualHours: form.get("actualHours"),
      notes: String(form.get("notes") ?? "").trim() || null,
    });
  }

  async function quality(event: FormEvent<HTMLFormElement>, jobId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run("/api/v1/quality/checks", "POST", "Control de calidad registrado.", {
      productionJobId: jobId,
      result: form.get("result"),
      observations: String(form.get("observations") ?? "").trim() || null,
    });
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title={order.folio}
        description={`Pedido ${order.orderFolio ?? "—"} — ${order.customerName ?? "Cliente"}`}
        actions={
          <>
            <Badge variant="secondary">{order.status}</Badge>
            {canManage && order.canClose && order.status !== "CLOSED" ? (
              <Button
                type="button"
                disabled={pending}
                onClick={() =>
                  void run(`/api/v1/production/orders/${order.id}/close`, "POST", "Orden cerrada.", {})
                }
              >
                Cerrar orden
              </Button>
            ) : null}
          </>
        }
      />

      {order.lines.map((line) => (
        <Card key={line.orderItemId}>
          <CardHeader>
            <CardTitle>
              {line.description} {line.skuSnapshot ? `(${line.skuSnapshot})` : ""} × {line.quantity}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <p className="text-sm text-muted-foreground">
              {line.readyForDelivery ? "Listo para entrega" : "Pendiente de aprobación"}
            </p>
            {line.jobs.map((job) => (
              <ProductionJobPanel
                key={job.id}
                job={job}
                canManage={canManage}
                pending={pending}
                activePrinters={activePrinters}
                activeMaterials={activeMaterials}
                onAssign={(event) => assign(event, job.id)}
                onStart={(event) => start(event, job.id)}
                onFinish={(event) => finish(event, job.id)}
                onQuality={(event) => quality(event, job.id)}
                onRun={run}
              />
            ))}
          </CardContent>
        </Card>
      ))}
    </section>
  );
}

function ProductionJobPanel({
  job,
  canManage,
  pending,
  activePrinters,
  activeMaterials,
  onAssign,
  onStart,
  onFinish,
  onQuality,
  onRun,
}: {
  job: Job;
  canManage: boolean;
  pending: boolean;
  activePrinters: PrinterOption[];
  activeMaterials: MaterialOption[];
  onAssign: (event: FormEvent<HTMLFormElement>) => void;
  onStart: (event: FormEvent<HTMLFormElement>) => void;
  onFinish: (event: FormEvent<HTMLFormElement>) => void;
  onQuality: (event: FormEvent<HTMLFormElement>) => void;
  onRun: (path: string, method: string, successMessage: string, body?: unknown) => Promise<void>;
}) {
  return (
    <div className="grid gap-4 rounded-lg border p-4">
      <div className="grid gap-1">
        <h3 className="text-sm font-medium">
          Trabajo {job.id.slice(0, 8)} — {job.status}
          {job.replacesJobId ? " (reimpresión)" : ""}
        </h3>
        <p className="text-sm text-muted-foreground">
          Impresora: {job.printerName ?? "sin asignar"} · Estimado: {job.estimatedHours ?? "—"} h · Real:{" "}
          {job.actualHours ?? "—"} h · Efectivo: {job.effectiveHours} h · Transcurrido: {job.elapsedHours} h
        </p>
        {job.consumptions.length > 0 ? (
          <p className="text-sm text-muted-foreground">
            Consumos:{" "}
            {job.consumptions.map((item) => `${item.quantityG} g ($${item.totalCostSnapshot})`).join(", ")}
          </p>
        ) : null}
        {job.qualityCheck ? (
          <p className="text-sm text-muted-foreground">
            Calidad: {job.qualityCheck.result}
            {job.qualityCheck.observations ? ` — ${job.qualityCheck.observations}` : ""}
          </p>
        ) : null}
      </div>

      {canManage && (job.status === "PENDING" || job.status === "SCHEDULED") ? (
        <form className="grid gap-4" onSubmit={onAssign}>
          <Field label="Impresora">
            <SelectControl name="printerId" required defaultValue={job.printerId ?? activePrinters[0]?.id}>
              {activePrinters.map((printer) => (
                <option key={printer.id} value={printer.id}>
                  {printer.name}
                </option>
              ))}
            </SelectControl>
          </Field>
          <Button type="submit" disabled={pending || activePrinters.length === 0}>
            Asignar
          </Button>
        </form>
      ) : null}

      {canManage && job.status === "SCHEDULED" ? (
        <form className="grid gap-4" onSubmit={onStart}>
          <Field label="Horas estimadas">
            <Input name="estimatedHours" required inputMode="decimal" />
          </Field>
          <Field label="Material">
            <SelectControl name="materialId" required defaultValue={activeMaterials[0]?.id}>
              {activeMaterials.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.name}
                </option>
              ))}
            </SelectControl>
          </Field>
          <Field label="Gramos">
            <Input name="quantityG" required inputMode="decimal" />
          </Field>
          <Field label="Notas">
            <Input name="notes" maxLength={2000} />
          </Field>
          <Button type="submit" disabled={pending || activeMaterials.length === 0}>
            Iniciar y consumir
          </Button>
        </form>
      ) : null}

      {canManage && job.status === "IN_PRODUCTION" ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => void onRun(`/api/v1/production/jobs/${job.id}/pause`, "POST", "Trabajo pausado.", {})}
          >
            Pausar
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() =>
              void onRun(`/api/v1/production/jobs/${job.id}/fail`, "POST", "Trabajo marcado como fallido.", {
                notes: "Falla de impresión",
              })
            }
          >
            Fallar
          </Button>
        </div>
      ) : null}

      {canManage && job.status === "PAUSED" ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => void onRun(`/api/v1/production/jobs/${job.id}/resume`, "POST", "Trabajo reanudado.", {})}
          >
            Reanudar
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() =>
              void onRun(`/api/v1/production/jobs/${job.id}/fail`, "POST", "Trabajo marcado como fallido.", {
                notes: "Falla de impresión",
              })
            }
          >
            Fallar
          </Button>
        </div>
      ) : null}

      {canManage && (job.status === "IN_PRODUCTION" || job.status === "PAUSED") ? (
        <form className="grid gap-4" onSubmit={onFinish}>
          <Field label="Horas reales">
            <Input name="actualHours" required inputMode="decimal" />
          </Field>
          <Field label="Notas">
            <Input name="notes" maxLength={2000} />
          </Field>
          <Button type="submit" disabled={pending}>
            Terminar
          </Button>
        </form>
      ) : null}

      {canManage && (job.status === "PENDING" || job.status === "SCHEDULED") ? (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() =>
            void onRun(`/api/v1/production/jobs/${job.id}/cancel`, "POST", "Trabajo cancelado.", {
              notes: "Cancelado",
            })
          }
        >
          Cancelar trabajo
        </Button>
      ) : null}

      {canManage && job.status === "FINISHED" && !job.qualityCheck ? (
        <form className="grid gap-4" onSubmit={onQuality}>
          <Field label="Resultado">
            <SelectControl name="result" required defaultValue="APPROVED">
              <option value="APPROVED">Aprobado</option>
              <option value="REJECTED">Rechazado</option>
            </SelectControl>
          </Field>
          <Field label="Observaciones">
            <Input name="observations" maxLength={2000} />
          </Field>
          <Button type="submit" disabled={pending}>
            Registrar calidad
          </Button>
        </form>
      ) : null}

      {canManage && (job.status === "FAILED" || job.qualityCheck?.result === "REJECTED") ? (
        <Button
          type="button"
          disabled={pending}
          onClick={() => void onRun(`/api/v1/production/jobs/${job.id}/reprint`, "POST", "Reimpresión generada.", {})}
        >
          Generar reimpresión
        </Button>
      ) : null}

      <details className="text-sm">
        <summary className="cursor-pointer font-medium">Historial</summary>
        <ul className="mt-2 grid gap-1 text-muted-foreground">
          {job.events.map((event) => (
            <li key={`${event.occurredAt}-${event.newStatus}`}>
              {event.occurredAt}: {event.newStatus}
              {event.notes ? ` — ${event.notes}` : ""}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}