"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CatalogSelect } from "@/components/catalog-select";
import { DateTimeInput } from "@/components/date-time-input";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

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
  const [pending, setPending] = useState(false);

  const stockDescription = [
    `${material.stock.remainingGrams} g`,
    `valor $${material.stock.inventoryValue}`,
    `costo promedio ${material.stock.costPerGram ? `$${material.stock.costPerGram}/g` : "sin existencia"}`,
    `siguiente FIFO ${material.stock.nextFifoCostPerGram ? `$${material.stock.nextFifoCostPerGram}/g` : "—"}`,
  ].join(" · ");

  async function setActive() {
    if (!canManage) return;
    const result = await mutate(`/api/v1/materials/${material.id}/active`, "PATCH", {
      isActive: !material.isActive,
    });
    if (!notifyResult(result, material.isActive ? "Material desactivado." : "Material activado.")) return;
    router.refresh();
  }

  async function submitLot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const formElement = event.currentTarget;
    const data = new FormData(formElement);
    setPending(true);
    const result = await mutate(`/api/v1/materials/${material.id}/lots`, "POST", {
      lotCode: data.get("lotCode") || null,
      initialWeightG: data.get("initialWeightG"),
      purchaseCost: data.get("purchaseCost"),
      receivedAt: data.get("receivedAt") || null,
    });
    setPending(false);
    if (!notifyResult(result, "Entrada de bobina registrada.")) return;
    formElement.reset();
    router.refresh();
  }

  async function submitConsumption(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const formElement = event.currentTarget;
    const data = new FormData(formElement);
    setPending(true);
    const result = await mutate("/api/v1/inventory/consumptions", "POST", {
      materialId: material.id,
      quantityG: data.get("quantityG"),
      notes: data.get("notes") || null,
      referenceType: "manual",
    });
    setPending(false);
    if (!notifyResult(result, "Consumo registrado.")) return;
    formElement.reset();
    router.refresh();
  }

  async function submitAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const formElement = event.currentTarget;
    const data = new FormData(formElement);
    setPending(true);
    const result = await mutate("/api/v1/inventory/adjustments", "POST", {
      lotId: data.get("lotId"),
      direction: data.get("direction"),
      quantityG: data.get("quantityG"),
      notes: data.get("notes") || null,
    });
    setPending(false);
    if (!notifyResult(result, "Ajuste registrado.")) return;
    formElement.reset();
    router.refresh();
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title={material.name}
        description={`${material.materialType}${material.color ? ` · ${material.color}` : ""}`}
        actions={
          <>
            <StatusBadge active={material.isActive} />
            {canManage ? (
              <Button type="button" variant="outline" onClick={() => void setActive()}>
                {material.isActive ? "Desactivar" : "Activar"}
              </Button>
            ) : null}
          </>
        }
      />

      <Card>
        <CardContent className="pt-6">
          <p className="text-sm text-muted-foreground">{stockDescription}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Bobinas</CardTitle>
        </CardHeader>
        <CardContent>
          {material.lots.length === 0 ? (
            <EmptyState message="Sin bobinas." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Inicial</TableHead>
                  <TableHead>Restante</TableHead>
                  <TableHead>Costo</TableHead>
                  <TableHead>$/g</TableHead>
                  <TableHead>Recibida</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {material.lots.map((lot) => (
                  <TableRow key={lot.id}>
                    <TableCell>{lot.lotCode ?? "—"}</TableCell>
                    <TableCell>{lot.initialWeightG} g</TableCell>
                    <TableCell>{lot.remainingWeightG} g</TableCell>
                    <TableCell>${lot.purchaseCost}</TableCell>
                    <TableCell>${lot.unitCostPerGram}</TableCell>
                    <TableCell>{new Date(lot.receivedAt).toLocaleDateString("es-MX")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {canManage && material.isActive ? (
        <Card>
          <CardHeader>
            <CardTitle>Entrada de bobina</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4" onSubmit={submitLot}>
              <Field label="Código">
                <Input name="lotCode" maxLength={100} />
              </Field>
              <Field label="Peso (g)">
                <Input name="initialWeightG" type="number" min="0.0001" step="0.0001" required />
              </Field>
              <Field label="Costo de compra">
                <Input name="purchaseCost" type="number" min="0" step="0.01" required />
              </Field>
              <Field label="Recibida">
                <DateTimeInput name="receivedAt" type="datetime-local" />
              </Field>
              <Button type="submit" disabled={pending}>
                Registrar entrada
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {canManage && material.isActive ? (
        <Card>
          <CardHeader>
            <CardTitle>Consumo FIFO</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4" onSubmit={submitConsumption}>
              <Field label="Gramos">
                <Input name="quantityG" type="number" min="0.0001" step="0.0001" required />
              </Field>
              <Field label="Notas">
                <Input name="notes" maxLength={2000} />
              </Field>
              <Button type="submit" disabled={pending}>
                Consumir
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {canManage && material.lots.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Ajuste</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4" onSubmit={submitAdjustment}>
              <Field label="Bobina">
                <CatalogSelect
                  name="lotId"
                  required
                  defaultValue={material.lots[0]?.id}
                  options={material.lots.map((lot) => ({
                    value: lot.id,
                    label: `${lot.lotCode ?? lot.id.slice(0, 8)} · ${lot.remainingWeightG} g`,
                  }))}
                />
              </Field>
              <Field label="Dirección">
                <CatalogSelect
                  name="direction"
                  defaultValue="out"
                  options={[
                    { value: "out", label: "Salida" },
                    { value: "in", label: "Entrada" },
                  ]}
                />
              </Field>
              <Field label="Gramos">
                <Input name="quantityG" type="number" min="0.0001" step="0.0001" required />
              </Field>
              <Field label="Notas">
                <Input name="notes" maxLength={2000} />
              </Field>
              <Button type="submit" disabled={pending}>
                Ajustar
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Movimientos</CardTitle>
        </CardHeader>
        <CardContent>
          {material.movements.length === 0 ? (
            <EmptyState message="Sin movimientos." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Gramos</TableHead>
                  <TableHead>Notas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {material.movements.map((movement) => (
                  <TableRow key={movement.id}>
                    <TableCell>{new Date(movement.createdAt).toLocaleString("es-MX")}</TableCell>
                    <TableCell>{movementLabel[movement.movementType] ?? movement.movementType}</TableCell>
                    <TableCell>{movement.quantityG}</TableCell>
                    <TableCell>{movement.notes ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </section>
  );
}