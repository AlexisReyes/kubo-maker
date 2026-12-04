"use client";

import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  isActive: boolean;
};

export function PrintersAdmin({ printers, canManage }: { printers: PrinterRow[]; canManage: boolean }) {
  const router = useRouter();

  async function createPrinter(form: FormData) {
    if (!canManage) return false;
    const optional = (name: string) => {
      const value = String(form.get(name) ?? "").trim();
      return value === "" ? null : value;
    };
    const result = await mutate("/api/v1/costs/printers", "POST", {
      name: form.get("name"),
      model: optional("model"),
      powerKw: form.get("powerKw"),
      acquisitionCost: optional("acquisitionCost"),
      residualValue: optional("residualValue"),
      usefulLifeHours: optional("usefulLifeHours"),
      maintenanceCostPerHour: optional("maintenanceCostPerHour"),
    });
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
              <Field label="Nombre">
                <Input name="name" required maxLength={100} />
              </Field>
              <Field label="Modelo">
                <Input name="model" maxLength={100} />
              </Field>
              <Field label="Potencia (kW)">
                <Input name="powerKw" type="number" min="0.0001" step="0.0001" required />
              </Field>
              <Field label="Costo de adquisición">
                <Input name="acquisitionCost" type="number" min="0" step="0.01" />
              </Field>
              <Field label="Valor residual">
                <Input name="residualValue" type="number" min="0" step="0.01" />
              </Field>
              <Field label="Vida útil (horas)">
                <Input name="usefulLifeHours" type="number" min="0.01" step="0.01" />
              </Field>
              <Field label="Mantenimiento por hora">
                <Input name="maintenanceCostPerHour" type="number" min="0" step="0.0001" />
              </Field>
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
                      <span className="font-medium">{printer.name}</span>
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
