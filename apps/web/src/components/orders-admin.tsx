"use client";

import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type OrderSummary = {
  id: string;
  folio: string;
  customerName?: string;
  status: string;
  total: string;
  balance: string;
  paymentCoverage: string;
  createdAt: string;
};

export function OrdersAdmin({ orders, canCreate }: { orders: OrderSummary[]; canCreate: boolean }) {
  return (
    <section className="grid gap-4">
      <PageHeader
        title="Pedidos"
        actions={
          canCreate ? (
            <Button asChild>
              <Link href="/panel/orders/new">
                <PlusIcon />
                Venta directa
              </Link>
            </Button>
          ) : null
        }
      />
      {orders.length === 0 ? (
        <EmptyState message="No hay pedidos todavía." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Saldo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell>
                      <Link href={`/panel/orders/${order.id}`} className="font-medium hover:underline">
                        {order.folio}
                      </Link>
                    </TableCell>
                    <TableCell>{order.customerName ?? "Cliente"}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{order.status}</Badge>
                    </TableCell>
                    <TableCell>${order.total}</TableCell>
                    <TableCell>
                      ${order.balance}
                      <span className="mt-0.5 block text-sm text-muted-foreground">{order.paymentCoverage}</span>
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
