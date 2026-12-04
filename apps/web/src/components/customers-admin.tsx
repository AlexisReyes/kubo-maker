"use client";

import Link from "next/link";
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

export type ManagedCustomer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  isActive: boolean;
};

export function CustomersAdmin({
  customers,
  canManage,
}: {
  customers: ManagedCustomer[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return customers;
    return customers.filter((customer) =>
      `${customer.name} ${customer.phone ?? ""} ${customer.email ?? ""}`.toLowerCase().includes(term),
    );
  }, [customers, query]);

  async function createCustomer(form: FormData) {
    if (!canManage) return false;
    const result = await mutate("/api/v1/customers", "POST", {
      name: form.get("name"),
      phone: form.get("phone") || null,
      email: form.get("email") || null,
      notes: form.get("notes") || null,
    });
    if (!notifyResult(result, "Cliente creado.")) return false;
    router.refresh();
    return true;
  }

  async function setActive(customer: ManagedCustomer) {
    if (!canManage) return;
    const result = await mutate(`/api/v1/customers/${customer.id}/active`, "PATCH", {
      isActive: !customer.isActive,
    });
    if (!notifyResult(result, customer.isActive ? "Cliente desactivado." : "Cliente activado.")) return;
    router.refresh();
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Clientes"
        actions={
          canManage ? (
            <FormDialog
              triggerLabel="Nuevo cliente"
              title="Nuevo cliente"
              description="Captura los datos del cliente."
              submitLabel="Crear cliente"
              onSubmit={createCustomer}
            >
              <Field label="Nombre">
                <Input name="name" required maxLength={200} />
              </Field>
              <Field label="Teléfono">
                <Input name="phone" maxLength={30} />
              </Field>
              <Field label="Correo">
                <Input name="email" type="email" maxLength={255} />
              </Field>
              <Field label="Notas">
                <Input name="notes" maxLength={5000} />
              </Field>
            </FormDialog>
          ) : null
        }
      />

      <Field label="Buscar">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre, teléfono o correo" />
      </Field>

      {visible.length === 0 ? (
        <EmptyState message="No hay clientes que coincidan con la búsqueda." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Teléfono</TableHead>
                  <TableHead>Correo</TableHead>
                  <TableHead>Estado</TableHead>
                  {canManage ? <TableHead>Acciones</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((customer) => (
                  <TableRow key={customer.id}>
                    <TableCell>
                      <Link href={`/panel/customers/${customer.id}`} className="font-medium hover:underline">
                        {customer.name}
                      </Link>
                    </TableCell>
                    <TableCell>{customer.phone ?? "—"}</TableCell>
                    <TableCell>{customer.email ?? "—"}</TableCell>
                    <TableCell>
                      <StatusBadge active={customer.isActive} />
                    </TableCell>
                    {canManage ? (
                      <TableCell>
                        <Button type="button" variant="outline" size="sm" onClick={() => void setActive(customer)}>
                          {customer.isActive ? "Desactivar" : "Activar"}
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
    </section>
  );
}
