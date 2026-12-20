"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CatalogSelect } from "@/components/catalog-select";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

export type ReadyLine = {
  orderItemId: string;
  description: string;
  sku: string | null;
  ordered: string;
  delivered: string;
  shippable: string;
};

export type ReadyOrder = {
  id: string;
  folio: string;
  customerName: string;
  lines: ReadyLine[];
};

export type DeliveryRow = {
  id: string;
  orderFolio: string;
  customerName: string;
  deliveryType: string;
  status: string;
  deliveredAt: string;
  items: Array<{ id: string; description: string; quantity: string }>;
};

function typeLabel(deliveryType: string): string {
  return deliveryType === "OWN_COURIER" ? "Repartidor propio" : "Local";
}

export function DeliveriesAdmin({
  ready,
  deliveries,
  canManage,
}: {
  ready: ReadyOrder[];
  deliveries: DeliveryRow[];
  canManage: boolean;
}) {
  const router = useRouter();

  async function deliver(order: ReadyOrder, form: FormData): Promise<boolean> {
    const items = order.lines.flatMap((line) => {
      const raw = String(form.get(`qty:${line.orderItemId}`) ?? "").trim();
      if (raw === "" || Number(raw) === 0) return [];
      return [{ orderItemId: line.orderItemId, quantity: raw }];
    });
    if (items.length === 0) {
      toast.error("Indica al menos una cantidad a entregar.");
      return false;
    }
    const result = await mutate("/api/v1/deliveries", "POST", {
      orderId: order.id,
      deliveryType: String(form.get("deliveryType") || "LOCAL"),
      notes: null,
      items,
    });
    if (!notifyResult(result, "Entrega registrada.")) return false;
    router.refresh();
    return true;
  }

  return (
    <section className="grid gap-4">
      <PageHeader title="Entregas" description="Pedidos con producto terminado pendiente de entregar." />
      {ready.length === 0 ? (
        <EmptyState message="No hay pedidos listos para entrega." />
      ) : (
        <div className="grid gap-3">
          {ready.map((order) => (
            <Card key={order.id}>
              <CardContent className="grid gap-3 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold">{order.folio}</p>
                    <p className="text-sm text-muted-foreground">{order.customerName}</p>
                  </div>
                  {canManage ? (
                    <FormDialog
                      triggerLabel="Entregar"
                      title={`Entregar ${order.folio}`}
                      submitLabel="Registrar entrega"
                      onSubmit={(form) => deliver(order, form)}
                    >
                      <Field label="Modalidad">
                        <CatalogSelect
                          name="deliveryType"
                          defaultValue="LOCAL"
                          options={[
                            { value: "LOCAL", label: "Local" },
                            { value: "OWN_COURIER", label: "Repartidor propio" },
                          ]}
                        />
                      </Field>
                      {order.lines.map((line) => (
                        <Field key={line.orderItemId} label={`${line.description} (hasta ${line.shippable})`}>
                          <Input name={`qty:${line.orderItemId}`} defaultValue={line.shippable} inputMode="decimal" />
                        </Field>
                      ))}
                    </FormDialog>
                  ) : null}
                </div>
                <ul className="grid gap-1 text-sm">
                  {order.lines.map((line) => (
                    <li key={line.orderItemId}>
                      {line.description}: {line.shippable} listos de {line.ordered}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <h2 className="text-lg font-bold">Historial</h2>
      {deliveries.length === 0 ? (
        <EmptyState message="Todavía no hay entregas." />
      ) : (
        <Card>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Pedido</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Modalidad</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Partidas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deliveries.map((delivery) => (
                  <TableRow key={delivery.id}>
                    <TableCell>{new Date(delivery.deliveredAt).toLocaleString("es-MX")}</TableCell>
                    <TableCell className="font-medium">{delivery.orderFolio}</TableCell>
                    <TableCell>{delivery.customerName}</TableCell>
                    <TableCell>{typeLabel(delivery.deliveryType)}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">Entregada</Badge>
                    </TableCell>
                    <TableCell>
                      {delivery.items.map((item) => `${item.description} (${item.quantity})`).join(", ")}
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
