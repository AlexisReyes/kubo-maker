"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

export type MaterialRow = {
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
  };
};

export function MaterialsAdmin({ materials, canManage }: { materials: MaterialRow[]; canManage: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return materials;
    return materials.filter((material) =>
      `${material.name} ${material.materialType} ${material.brand ?? ""} ${material.color ?? ""}`
        .toLowerCase()
        .includes(term),
    );
  }, [materials, query]);

  async function createMaterial(form: FormData) {
    if (!canManage) return false;
    const waste = String(form.get("wastePercentage") ?? "").trim();
    const result = await mutate("/api/v1/materials", "POST", {
      name: form.get("name"),
      materialType: form.get("materialType"),
      brand: form.get("brand") || null,
      color: form.get("color") || null,
      wastePercentage: waste === "" ? null : waste,
    });
    if (!notifyResult(result, "Material creado.")) return false;
    router.refresh();
    return true;
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Materiales"
        actions={
          canManage ? (
            <FormDialog
              triggerLabel="Nuevo material"
              title="Nuevo material"
              submitLabel="Crear material"
              onSubmit={createMaterial}
            >
              <Field label="Nombre">
                <Input name="name" required maxLength={150} />
              </Field>
              <Field label="Tipo">
                <Input name="materialType" required maxLength={50} placeholder="PLA" />
              </Field>
              <Field label="Marca">
                <Input name="brand" maxLength={100} />
              </Field>
              <Field label="Color">
                <Input name="color" maxLength={100} />
              </Field>
              <Field label="Desperdicio %">
                <Input name="wastePercentage" type="number" min="0" max="999.9999" step="0.0001" />
              </Field>
            </FormDialog>
          ) : null
        }
      />

      <Field label="Buscar">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} />
      </Field>

      {visible.length === 0 ? (
        <EmptyState message="Sin materiales." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Material</TableHead>
                  <TableHead>Existencia</TableHead>
                  <TableHead>Costo por gramo</TableHead>
                  <TableHead>Valor</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((material) => (
                  <TableRow key={material.id}>
                    <TableCell>
                      <Link href={`/panel/materials/${material.id}`} className="font-medium hover:underline">
                        {material.name}
                      </Link>
                      <span className="mt-0.5 block text-sm text-muted-foreground">
                        {material.materialType}
                        {material.color ? ` · ${material.color}` : ""}
                        {material.wastePercentage ? ` · desperdicio ${material.wastePercentage}%` : ""}
                      </span>
                    </TableCell>
                    <TableCell>{material.stock.remainingGrams} g</TableCell>
                    <TableCell>{material.stock.costPerGram ? `$${material.stock.costPerGram}` : "—"}</TableCell>
                    <TableCell>${material.stock.inventoryValue}</TableCell>
                    <TableCell>
                      <StatusBadge active={material.isActive} />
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
