"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { Field, SelectControl } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

export type EligibleOrder = {
  id: string;
  folio: string;
  customerName: string;
  createdAt: string;
  items: Array<{ id: string; description: string; skuSnapshot: string | null; quantity: string }>;
};

export type ProductionOrderSummary = {
  id: string;
  folio: string;
  orderFolio?: string;
  customerName?: string;
  status: string;
  createdAt: string;
  canClose: boolean;
};

export function ProductionAdmin({
  orders,
  eligible,
  canManage,
}: {
  orders: ProductionOrderSummary[];
  eligible: EligibleOrder[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [orderId, setOrderId] = useState(eligible[0]?.id ?? "");

  async function createOrder(form: FormData) {
    if (!canManage) return false;
    const selected = String(form.get("orderId") || orderId);
    if (!selected) {
      toast.error("Selecciona un pedido.");
      return false;
    }
    const result = await mutate("/api/v1/production/orders", "POST", { orderId: selected });
    if (!notifyResult(result, "Orden de fabricación creada.")) return false;
    const created = result.payload as { id: string };
    router.push(`/panel/production/${created.id}`);
    router.refresh();
    return true;
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Taller"
        actions={
          canManage && eligible.length > 0 ? (
            <FormDialog
              triggerLabel="Nueva orden"
              title="Nueva orden de fabricación"
              submitLabel="Crear orden"
              onSubmit={createOrder}
            >
              <Field label="Pedido">
                <SelectControl
                  name="orderId"
                  value={orderId}
                  onChange={(event) => setOrderId(event.target.value)}
                  required
                >
                  {eligible.map((order) => (
                    <option key={order.id} value={order.id}>
                      {order.folio} — {order.customerName} ({order.items.length} partidas)
                    </option>
                  ))}
                </SelectControl>
              </Field>
            </FormDialog>
          ) : null
        }
      />

      {canManage && eligible.length === 0 ? (
        <EmptyState message="No hay pedidos abiertos sin orden de fabricación." />
      ) : null}

      {orders.length === 0 ? (
        <EmptyState message="No hay órdenes de fabricación todavía." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Pedido</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell>
                      <Link href={`/panel/production/${order.id}`} className="font-medium hover:underline">
                        {order.folio}
                      </Link>
                    </TableCell>
                    <TableCell>{order.orderFolio ?? order.id}</TableCell>
                    <TableCell>{order.customerName ?? "Cliente"}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{order.status}</Badge>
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
