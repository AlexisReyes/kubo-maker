"use client";

import { DEFAULT_MATERIAL_TYPE, MATERIAL_TYPES } from "@kubo-maker/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { BrandTaggingSelect } from "@/components/brand-tagging-select";
import { EmptyState } from "@/components/empty-state";
import { Field, SelectControl } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import {
  SortableTableHead,
  compareNullableNumber,
  compareText,
  toggleSort,
  type SortDirection,
} from "@/components/sortable-table-head";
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

type MaterialSortKey = "name" | "remainingGrams" | "costPerGram" | "inventoryValue";

export function MaterialsAdmin({ materials, canManage }: { materials: MaterialRow[]; canManage: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<MaterialSortKey>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  const brands = useMemo(() => {
    const seen = new Map<string, string>();
    for (const material of materials) {
      const brand = material.brand?.trim();
      if (!brand) continue;
      const key = brand.toLowerCase();
      if (!seen.has(key)) seen.set(key, brand);
    }
    return [...seen.values()].sort((left, right) => left.localeCompare(right, "es"));
  }, [materials]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = term
      ? materials.filter((material) =>
          `${material.name} ${material.materialType} ${material.brand ?? ""} ${material.color ?? ""}`
            .toLowerCase()
            .includes(term),
        )
      : materials;
    return [...filtered].sort((left, right) => {
      if (sortKey === "name") return compareText(left.name, right.name, sortDirection);
      if (sortKey === "remainingGrams") {
        return compareNullableNumber(left.stock.remainingGrams, right.stock.remainingGrams, sortDirection);
      }
      if (sortKey === "costPerGram") {
        return compareNullableNumber(left.stock.costPerGram, right.stock.costPerGram, sortDirection);
      }
      return compareNullableNumber(left.stock.inventoryValue, right.stock.inventoryValue, sortDirection);
    });
  }, [materials, query, sortDirection, sortKey]);

  function sortBy(key: MaterialSortKey) {
    const next = toggleSort(sortKey, sortDirection, key);
    setSortKey(next.key);
    setSortDirection(next.direction);
  }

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
              <Field label="Tipo" htmlFor="material-type">
                <SelectControl id="material-type" name="materialType" required defaultValue={DEFAULT_MATERIAL_TYPE}>
                  {MATERIAL_TYPES.map((materialType) => (
                    <option key={materialType} value={materialType}>
                      {materialType}
                    </option>
                  ))}
                </SelectControl>
              </Field>
              <Field label="Marca" htmlFor="material-brand">
                <BrandTaggingSelect brands={brands} />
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
                  <SortableTableHead
                    label="Material"
                    active={sortKey === "name"}
                    direction={sortDirection}
                    onSort={() => sortBy("name")}
                  />
                  <SortableTableHead
                    label="Existencia"
                    active={sortKey === "remainingGrams"}
                    direction={sortDirection}
                    onSort={() => sortBy("remainingGrams")}
                  />
                  <SortableTableHead
                    label="Costo por gramo"
                    active={sortKey === "costPerGram"}
                    direction={sortDirection}
                    onSort={() => sortBy("costPerGram")}
                  />
                  <SortableTableHead
                    label="Valor"
                    active={sortKey === "inventoryValue"}
                    direction={sortDirection}
                    onSort={() => sortBy("inventoryValue")}
                  />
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
