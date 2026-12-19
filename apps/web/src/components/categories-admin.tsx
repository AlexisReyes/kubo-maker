"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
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

export type ManagedCategory = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
};

export function CategoriesAdmin({
  categories,
  canManage,
}: {
  categories: ManagedCategory[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return categories;
    return categories.filter((category) =>
      `${category.name} ${category.description ?? ""}`.toLowerCase().includes(term),
    );
  }, [categories, query]);

  async function createCategory(form: FormData) {
    if (!canManage) return false;
    const result = await mutate("/api/v1/categories", "POST", {
      name: form.get("name"),
      description: form.get("description") || null,
    });
    if (!notifyResult(result, "Categoría creada.")) return false;
    router.refresh();
    return true;
  }

  async function setActive(category: ManagedCategory) {
    if (!canManage) return;
    const result = await mutate(`/api/v1/categories/${category.id}/active`, "PATCH", {
      isActive: !category.isActive,
    });
    if (!notifyResult(result, category.isActive ? "Categoría desactivada." : "Categoría activada.")) return;
    router.refresh();
  }

  async function updateCategory(category: ManagedCategory, form: FormData) {
    if (!canManage) return false;
    const result = await mutate(`/api/v1/categories/${category.id}`, "PATCH", {
      name: form.get("name"),
      description: form.get("description") || null,
    });
    if (!notifyResult(result, "Categoría actualizada.")) return false;
    router.refresh();
    return true;
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Categorías"
        actions={
          canManage ? (
            <FormDialog
              triggerLabel="Nueva categoría"
              title="Nueva categoría"
              submitLabel="Crear categoría"
              onSubmit={createCategory}
            >
              <Field label="Nombre">
                <Input name="name" required maxLength={100} />
              </Field>
              <Field label="Descripción">
                <Input name="description" maxLength={5000} />
              </Field>
            </FormDialog>
          ) : null
        }
      />

      <Field label="Buscar">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre" />
      </Field>

      {visible.length === 0 ? (
        <EmptyState message="No hay categorías que coincidan con la búsqueda." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Descripción</TableHead>
                  <TableHead>Estado</TableHead>
                  {canManage ? <TableHead>Acciones</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((category) => (
                  <TableRow key={category.id}>
                    <TableCell className="font-medium">{category.name}</TableCell>
                    <TableCell>{category.description ?? "—"}</TableCell>
                    <TableCell>
                      <StatusBadge active={category.isActive} />
                    </TableCell>
                    {canManage ? (
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <FormDialog
                            key={category.id}
                            triggerLabel="Editar"
                            title="Editar categoría"
                            submitLabel="Guardar cambios"
                            triggerVariant="outline"
                            triggerSize="sm"
                            showTriggerIcon={false}
                            onSubmit={(form) => updateCategory(category, form)}
                          >
                            <Field label="Nombre">
                              <Input name="name" required maxLength={100} defaultValue={category.name} />
                            </Field>
                            <Field label="Descripción">
                              <Input name="description" maxLength={5000} defaultValue={category.description ?? ""} />
                            </Field>
                          </FormDialog>
                          <Button type="button" variant="outline" size="sm" onClick={() => void setActive(category)}>
                            {category.isActive ? "Desactivar" : "Activar"}
                          </Button>
                        </div>
                      </TableCell>
                    ) : null}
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
