"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { EmptyState } from "@/components/empty-state";
import { DateTimeInput } from "@/components/date-time-input";
import { Field } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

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
  countAcquisitionAsExpense: boolean;
  purchasedAt: string | null;
  isActive: boolean;
};

function printerPayload(form: FormData) {
  const optional = (name: string) => {
    const value = String(form.get(name) ?? "").trim();
    return value === "" ? null : value;
  };
  const countAcquisitionAsExpense = form.get("countAcquisitionAsExpense") === "on";
  return {
    name: form.get("name"),
    model: optional("model"),
    powerKw: form.get("powerKw"),
    acquisitionCost: optional("acquisitionCost"),
    residualValue: optional("residualValue"),
    usefulLifeHours: optional("usefulLifeHours"),
    maintenanceCostPerHour: optional("maintenanceCostPerHour"),
    countAcquisitionAsExpense,
    purchasedAt: countAcquisitionAsExpense ? optional("purchasedAt") : null,
  };
}

function PrinterFields({ printer }: { printer?: PrinterRow }) {
  const [countAsExpense, setCountAsExpense] = useState(printer?.countAcquisitionAsExpense ?? false);

  return (
    <>
      <Field label="Nombre">
        <Input name="name" required maxLength={100} defaultValue={printer?.name ?? ""} />
      </Field>
      <Field label="Modelo">
        <Input name="model" maxLength={100} defaultValue={printer?.model ?? ""} />
      </Field>
      <Field
        label="Potencia (kW)"
        hint="Consumo eléctrico de la impresora. El costo es este valor por las horas de impresión y la tarifa de energía."
      >
        <Input name="powerKw" type="number" min="0.0001" step="0.0001" required defaultValue={printer?.powerKw ?? ""} />
      </Field>
      <Field
        label="Costo de adquisición"
        hint="Precio pagado por la impresora, el que quieres recuperar con la depreciación."
      >
        <Input
          name="acquisitionCost"
          type="number"
          min="0"
          step="0.01"
          required={countAsExpense}
          defaultValue={printer?.acquisitionCost ?? ""}
        />
      </Field>
      <div className="grid gap-2">
        <div className="flex items-start gap-2">
          <input
            id="count-acquisition-as-expense"
            name="countAcquisitionAsExpense"
            type="checkbox"
            className="mt-1 size-4 rounded border border-input"
            checked={countAsExpense}
            onChange={(event) => setCountAsExpense(event.target.checked)}
          />
          <Label htmlFor="count-acquisition-as-expense" className="font-normal leading-snug">
            Considerar el costo de adquisición como gasto
          </Label>
        </div>
        <p className="text-sm text-muted-foreground">
          Si lo marcas, el importe entra una sola vez en el estado de resultados del panel.
        </p>
      </div>
      {countAsExpense ? (
        <Field
          label="Fecha de compra"
          htmlFor="printer-purchased-at"
          hint="Día en que se registra el gasto en la gráfica del panel."
        >
          <DateTimeInput
            id="printer-purchased-at"
            name="purchasedAt"
            type="date"
            required
            defaultValue={printer?.purchasedAt ?? ""}
          />
        </Field>
      ) : null}
      <Field
        label="Valor residual"
        hint="Lo que esperas recuperar al terminar la vida útil. Usa 0 si no la vas a revender."
      >
        <Input name="residualValue" type="number" min="0" step="0.01" defaultValue={printer?.residualValue ?? ""} />
      </Field>
      <Field
        label="Vida útil (horas)"
        hint="Horas de impresión previstas antes de reemplazarla. No se captura en años."
      >
        <Input name="usefulLifeHours" type="number" min="0.01" step="0.01" defaultValue={printer?.usefulLifeHours ?? ""} />
      </Field>
      <Field
        label="Mantenimiento por hora"
        hint="Refacciones y servicio por cada hora de impresión. No incluye luz, filamento ni mano de obra."
      >
        <Input
          name="maintenanceCostPerHour"
          type="number"
          min="0"
          step="0.0001"
          defaultValue={printer?.maintenanceCostPerHour ?? ""}
        />
      </Field>
    </>
  );
}

export function PrintersAdmin({ printers, canManage }: { printers: PrinterRow[]; canManage: boolean }) {
  const router = useRouter();

  async function createPrinter(form: FormData) {
    if (!canManage) return false;
    const result = await mutate("/api/v1/costs/printers", "POST", printerPayload(form));
    if (!notifyResult(result, "Impresora creada.")) return false;
    router.refresh();
    return true;
  }

  async function setActive(printer: PrinterRow) {
    const result = await mutate(`/api/v1/costs/printers/${printer.id}/active`, "PATCH", {
      isActive: !printer.isActive,
    });
    if (!notifyResult(result, printer.isActive ? "Impresora desactivada." : "Impresora activada.")) return;
    router.refresh();
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Impresoras"
        actions={
          canManage ? (
            <FormDialog
              triggerLabel="Nueva impresora"
              title="Nueva impresora"
              submitLabel="Crear impresora"
              onSubmit={createPrinter}
            >
              <PrinterFields />
            </FormDialog>
          ) : null
        }
      />

      {printers.length === 0 ? (
        <EmptyState message="Sin impresoras." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Impresora</TableHead>
                  <TableHead>kW</TableHead>
                  <TableHead>Mantenimiento/h</TableHead>
                  <TableHead>Depreciación/h</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {printers.map((printer) => (
                  <TableRow key={printer.id}>
                    <TableCell>
                      <Link href={`/panel/printers/${printer.id}`} className="font-medium hover:underline">
                        {printer.name}
                      </Link>
                      <span className="mt-0.5 block text-sm text-muted-foreground">
                        {printer.model ?? "Sin modelo"}
                      </span>
                    </TableCell>
                    <TableCell>{printer.powerKw}</TableCell>
                    <TableCell>
                      {printer.maintenanceCostPerHour ? `$${printer.maintenanceCostPerHour}` : "—"}
                    </TableCell>
                    <TableCell>{printer.depreciationPerHour ? `$${printer.depreciationPerHour}` : "—"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge active={printer.isActive} />
                        {canManage ? (
                          <Button type="button" variant="outline" size="sm" onClick={() => void setActive(printer)}>
                            {printer.isActive ? "Desactivar" : "Activar"}
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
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

export function PrinterDetail({ printer, canManage }: { printer: PrinterRow; canManage: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function setActive() {
    if (!canManage || pending) return;
    const result = await mutate(`/api/v1/costs/printers/${printer.id}/active`, "PATCH", {
      isActive: !printer.isActive,
    });
    if (!notifyResult(result, printer.isActive ? "Impresora desactivada." : "Impresora activada.")) return;
    router.refresh();
  }

  async function updatePrinter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || pending) return;
    const formElement = event.currentTarget;
    setPending(true);
    const result = await mutate(`/api/v1/costs/printers/${printer.id}`, "PATCH", printerPayload(new FormData(formElement)));
    setPending(false);
    if (!notifyResult(result, "Impresora actualizada.")) return;
    router.refresh();
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title={printer.name}
        description={[
          printer.model ?? "Sin modelo",
          printer.depreciationPerHour ? `depreciación $${printer.depreciationPerHour}/h` : "sin depreciación",
        ].join(" · ")}
        actions={
          <>
            <StatusBadge active={printer.isActive} />
            {canManage ? (
              <Button type="button" variant="outline" onClick={() => void setActive()} disabled={pending}>
                {printer.isActive ? "Desactivar" : "Activar"}
              </Button>
            ) : null}
          </>
        }
      />
      {canManage ? (
        <Card>
          <CardContent className="grid gap-4 pt-6">
            <p className="text-sm text-muted-foreground">
              Los cálculos ya guardados conservan su importe. Los cálculos nuevos usan estos valores.
            </p>
            <form className="grid gap-4" onSubmit={(event) => void updatePrinter(event)} key={printerFormKey(printer)}>
              <PrinterFields printer={printer} />
              <Button type="submit" disabled={pending}>
                {pending ? "Guardando…" : "Guardar cambios"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="grid gap-2 pt-6 text-sm">
            <p>Potencia: {printer.powerKw} kW</p>
            <p>Mantenimiento/h: {printer.maintenanceCostPerHour ? `$${printer.maintenanceCostPerHour}` : "—"}</p>
            <p>Costo de adquisición: {printer.acquisitionCost ? `$${printer.acquisitionCost}` : "—"}</p>
          </CardContent>
        </Card>
      )}
    </section>
  );
}

function printerFormKey(printer: PrinterRow): string {
  return [
    printer.id,
    printer.name,
    printer.model ?? "",
    printer.powerKw,
    printer.acquisitionCost ?? "",
    printer.residualValue ?? "",
    printer.usefulLifeHours ?? "",
    printer.maintenanceCostPerHour ?? "",
    String(printer.countAcquisitionAsExpense),
    printer.purchasedAt ?? "",
  ].join("|");
}
