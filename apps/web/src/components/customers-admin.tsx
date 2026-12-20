"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CustomerCreateDialog, PROSPECTING_LABELS } from "@/components/customer-create-dialog";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import {
  SortableTableHead,
  compareNullableNumber,
  compareText,
  toggleSort,
  type SortDirection,
} from "@/components/sortable-table-head";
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
  prospectingSource: string | null;
  totalSold: string;
  isActive: boolean;
};

type CustomerSortKey = "name" | "totalSold";

export function CustomersAdmin({
  customers,
  canManage,
}: {
  customers: ManagedCustomer[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<CustomerSortKey>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = term
      ? customers.filter((customer) =>
          `${customer.name} ${customer.phone ?? ""} ${customer.email ?? ""}`.toLowerCase().includes(term),
        )
      : customers;
    return [...filtered].sort((left, right) => {
      if (sortKey === "name") return compareText(left.name, right.name, sortDirection);
      return compareNullableNumber(left.totalSold, right.totalSold, sortDirection);
    });
  }, [customers, query, sortDirection, sortKey]);

  function sortBy(key: CustomerSortKey) {
    const next = toggleSort(sortKey, sortDirection, key);
    setSortKey(next.key);
    setSortDirection(next.direction);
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
        actions={canManage ? <CustomerCreateDialog /> : null}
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
                  <SortableTableHead
                    label="Nombre"
                    active={sortKey === "name"}
                    direction={sortDirection}
                    onSort={() => sortBy("name")}
                  />
                  <TableHead>Teléfono</TableHead>
                  <TableHead>Correo</TableHead>
                  <TableHead>Fuente</TableHead>
                  <SortableTableHead
                    label="Vendido"
                    active={sortKey === "totalSold"}
                    direction={sortDirection}
                    onSort={() => sortBy("totalSold")}
                  />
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
                      {customer.prospectingSource
                        ? (PROSPECTING_LABELS[customer.prospectingSource] ?? customer.prospectingSource)
                        : "—"}
                    </TableCell>
                    <TableCell>${customer.totalSold}</TableCell>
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

export { PROSPECTING_LABELS, PROSPECTING_OPTIONS } from "@/components/customer-create-dialog";
