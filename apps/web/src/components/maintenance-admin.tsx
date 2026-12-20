"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CatalogSelect } from "@/components/catalog-select";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

export type MaintenanceScheduleRow = {
  id: string;
  printerId: string;
  printerName: string;
  kind: string;
  title: string;
  instructions: string;
  status: "OVERDUE" | "SOON" | "SCHEDULED";
  dueAt: string | null;
  progressLabel: string;
};

export type MaintenanceReminders = {
  overdue: number;
  soon: number;
};

export type MaintenanceStatusFilter = "ALL" | "OVERDUE" | "SOON" | "SCHEDULED";

function statusLabel(status: MaintenanceScheduleRow["status"]): string {
  if (status === "OVERDUE") return "Vencido";
  if (status === "SOON") return "Próximo";
  return "Programado";
}

function statusVariant(status: MaintenanceScheduleRow["status"]): "destructive" | "default" | "secondary" {
  if (status === "OVERDUE") return "destructive";
  if (status === "SOON") return "default";
  return "secondary";
}

export function MaintenanceAdmin({
  schedules,
  reminders,
  canManage,
  status,
  page,
  pageCount,
  total,
  rangeStart,
  rangeEnd,
}: {
  schedules: MaintenanceScheduleRow[];
  reminders: MaintenanceReminders;
  canManage: boolean;
  status: MaintenanceStatusFilter;
  page: number;
  pageCount: number;
  total: number;
  rangeStart: number;
  rangeEnd: number;
}) {
  const router = useRouter();

  async function complete(schedule: MaintenanceScheduleRow) {
    if (!canManage) return;
    const result = await mutate(`/api/v1/maintenance/${schedule.id}/complete`, "POST");
    if (!notifyResult(result, "Mantenimiento registrado.")) return;
    router.refresh();
  }

  return (
    <section className="grid gap-4">
      <PageHeader title="Mantenimiento" />

      {reminders.overdue > 0 || reminders.soon > 0 ? (
        <Alert variant={reminders.overdue > 0 ? "destructive" : "default"}>
          <AlertDescription>
            {reminders.overdue > 0
              ? `${reminders.overdue} mantenimiento(s) vencido(s)`
              : "Sin mantenimientos vencidos"}
            {" · "}
            {reminders.soon > 0
              ? `${reminders.soon} próximo(s)`
              : "sin próximos en la ventana de aviso"}
          </AlertDescription>
        </Alert>
      ) : (
        <Alert>
          <AlertDescription>No hay recordatorios próximos. El listado sigue ordenado por vencimiento.</AlertDescription>
        </Alert>
      )}

      <form method="get" className="flex flex-wrap items-end gap-3">
        <Field label="Estado" className="min-w-48">
          <CatalogSelect
            name="status"
            defaultValue={status}
            options={[
              { value: "ALL", label: "Todos" },
              { value: "OVERDUE", label: "Vencido" },
              { value: "SOON", label: "Próximo" },
              { value: "SCHEDULED", label: "Programado" },
            ]}
          />
        </Field>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
        {status !== "SOON" ? (
          <Button asChild variant="ghost" size="sm">
            <Link href="/panel/maintenance">Restablecer</Link>
          </Button>
        ) : null}
      </form>

      {schedules.length === 0 ? (
        <EmptyState
          message={
            total === 0
              ? "No hay mantenimientos con este estado para impresoras activas."
              : "No hay mantenimientos en esta página."
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Impresora</TableHead>
                  <TableHead>Tarea</TableHead>
                  <TableHead>Próximo</TableHead>
                  <TableHead>Estado</TableHead>
                  {canManage ? <TableHead>Acciones</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedules.map((schedule) => (
                  <TableRow key={schedule.id}>
                    <TableCell className="font-medium whitespace-nowrap">{schedule.printerName}</TableCell>
                    <TableCell className="min-w-0 max-w-xl">
                      <div className="grid gap-1">
                        <span className="font-medium">{schedule.title}</span>
                        <span className="line-clamp-3 break-words text-sm text-muted-foreground" title={schedule.instructions}>
                          {schedule.instructions}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="grid gap-1">
                        <span>{schedule.dueAt ?? "Por consumo"}</span>
                        <span className="text-sm text-muted-foreground">{schedule.progressLabel}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(schedule.status)}>{statusLabel(schedule.status)}</Badge>
                    </TableCell>
                    {canManage ? (
                      <TableCell>
                        <Button type="button" variant="outline" size="sm" onClick={() => void complete(schedule)}>
                          Marcar hecho
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {total > 0 ? (
        <nav className="flex flex-wrap items-center gap-3" aria-label="Paginación">
          {page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={maintenanceHref(page - 1, status)}>Anterior</Link>
            </Button>
          ) : (
            <Button type="button" variant="outline" size="sm" disabled>
              Anterior
            </Button>
          )}
          <span className="text-sm text-muted-foreground">
            {rangeStart}–{rangeEnd} de {total}
            {pageCount > 1 || page > 1 ? ` · Página ${page} de ${pageCount}` : ""}
          </span>
          {page < pageCount ? (
            <Button asChild variant="outline" size="sm">
              <Link href={maintenanceHref(page + 1, status)}>Siguiente</Link>
            </Button>
          ) : (
            <Button type="button" variant="outline" size="sm" disabled>
              Siguiente
            </Button>
          )}
        </nav>
      ) : null}
    </section>
  );
}

function maintenanceHref(page: number, status: MaintenanceStatusFilter): string {
  const params = new URLSearchParams();
  if (status !== "SOON") params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/panel/maintenance?${query}` : "/panel/maintenance";
}
