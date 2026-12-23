"use client";

import {
  DASHBOARD_RANGE_DAYS,
  OPERATING_EXPENSE_CATEGORIES,
  type DashboardRangeDays,
  type OperatingExpenseCategory,
} from "@kubo-maker/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { CatalogSelect } from "@/components/catalog-select";
import { DateTimeInput } from "@/components/date-time-input";
import { Field } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate } from "@/lib/api";

const CATEGORY_LABELS: Record<OperatingExpenseCategory, string> = {
  PACKAGING: "Empaques",
  LABELS: "Etiquetas",
  PAINT: "Pintura",
  GLUE: "Pegamento",
  TOOLS: "Herramientas",
  MEMBERSHIP: "Membresías",
  OTHER: "Otros",
};

export type DashboardPayload = {
  metrics: { sales: string; expenses: string; profit: string } | null;
  series: Array<{ date: string; sales: string; expenses: string; profit: string }> | null;
  pendingOrders: {
    total: number;
    items: Array<{ id: string; folio: string; customerName: string; balance: string }>;
  } | null;
  maintenance: {
    total: number;
    items: Array<{ id: string; printerName: string; title: string; status: "SOON" | "OVERDUE" }>;
  } | null;
  lowMaterials: {
    total: number;
    minimumGrams: number;
    items: Array<{ id: string; name: string; remainingGrams: string }>;
  } | null;
  lowFinished: {
    total: number;
    items: Array<{ productId: string | null; variantId: string | null; name: string; quantity: string }>;
  } | null;
};

export function PanelDashboard({
  email,
  canRegisterExpense,
  dashboard,
  rangeDays,
}: {
  email: string;
  canRegisterExpense: boolean;
  dashboard: DashboardPayload;
  rangeDays: DashboardRangeDays;
}) {
  const router = useRouter();
  const cards = metricCards(dashboard);

  async function registerExpense(form: FormData): Promise<boolean> {
    const result = await mutate("/api/v1/expenses", "POST", {
      category: form.get("category"),
      description: form.get("description"),
      amount: form.get("amount"),
      spentAt: form.get("spentAt"),
    });
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo registrar el gasto.");
      return false;
    }
    toast.success("Gasto registrado.");
    router.refresh();
    return true;
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Panel"
        description={`Sesión de ${email}. Ventas, gastos y utilidad de los últimos ${rangeDays} días.`}
        actions={
          canRegisterExpense ? (
            <FormDialog
              triggerLabel="Registrar gasto"
              title="Registrar gasto"
              description="Empaques, etiquetas, pintura y otros egresos que no son compra de bobina."
              submitLabel="Registrar gasto"
              onSubmit={registerExpense}
            >
              <Field label="Categoría" htmlFor="expense-category">
                <CatalogSelect
                  id="expense-category"
                  name="category"
                  required
                  defaultValue="PACKAGING"
                  options={OPERATING_EXPENSE_CATEGORIES.map((category) => ({
                    value: category,
                    label: CATEGORY_LABELS[category],
                  }))}
                />
              </Field>
              <Field label="Descripción" htmlFor="expense-description">
                <Input id="expense-description" name="description" required maxLength={200} />
              </Field>
              <Field label="Importe" htmlFor="expense-amount">
                <Input id="expense-amount" name="amount" type="number" min="0.01" step="0.01" required />
              </Field>
              <Field label="Fecha" htmlFor="expense-date">
                <DateTimeInput id="expense-date" name="spentAt" type="date" required defaultValue={todayInputValue()} />
              </Field>
            </FormDialog>
          ) : null
        }
      />

      <RangeSelect days={rangeDays} onChange={(days) => router.push(days === 7 ? "/panel" : `/panel?days=${days}`)} />

      {cards.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <Card key={card.label}>
              <CardHeader>
                <CardTitle className="text-sm font-medium text-muted-foreground">{card.label}</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold">{card.value}</CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {dashboard.series ? <SalesChart series={dashboard.series} rangeDays={rangeDays} /> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {dashboard.pendingOrders ? (
          <ListCard title="Pedidos pendientes" empty="No hay pedidos con saldo.">
            {dashboard.pendingOrders.items.length === 0 ? null : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Folio</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dashboard.pendingOrders.items.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell>
                        <Link className="font-medium text-primary underline-offset-4 hover:underline" href={`/panel/orders/${order.id}`}>
                          {order.folio}
                        </Link>
                      </TableCell>
                      <TableCell>{order.customerName}</TableCell>
                      <TableCell className="text-right">{moneyLabel(order.balance)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </ListCard>
        ) : null}

        {dashboard.maintenance ? (
          <ListCard title="Mantenimientos próximos" empty="No hay mantenimientos próximos ni vencidos.">
            {dashboard.maintenance.items.length === 0 ? null : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Impresora</TableHead>
                    <TableHead>Tarea</TableHead>
                    <TableHead>Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dashboard.maintenance.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <Link className="font-medium text-primary underline-offset-4 hover:underline" href="/panel/maintenance">
                          {item.printerName}
                        </Link>
                      </TableCell>
                      <TableCell>{item.title}</TableCell>
                      <TableCell>{item.status === "OVERDUE" ? "Vencido" : "Próximo"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </ListCard>
        ) : null}

        {dashboard.lowMaterials ? (
          <ListCard title="Materiales bajos" empty={`No hay materiales por debajo de ${dashboard.lowMaterials.minimumGrams} g.`}>
            {dashboard.lowMaterials.items.length === 0 ? null : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Material</TableHead>
                    <TableHead className="text-right">Gramos</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dashboard.lowMaterials.items.map((material) => (
                    <TableRow key={material.id}>
                      <TableCell>
                        <Link className="font-medium text-primary underline-offset-4 hover:underline" href={`/panel/materials/${material.id}`}>
                          {material.name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right">{material.remainingGrams}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </ListCard>
        ) : null}

        {dashboard.lowFinished ? (
          <ListCard title="Stock bajo" empty="No hay existencia libre por debajo del mínimo configurado.">
            {dashboard.lowFinished.items.length === 0 ? null : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Producto</TableHead>
                    <TableHead className="text-right">Cantidad</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dashboard.lowFinished.items.map((item) => (
                    <TableRow key={`${item.productId ?? ""}:${item.variantId ?? ""}:${item.name}`}>
                      <TableCell>
                        <Link className="font-medium text-primary underline-offset-4 hover:underline" href="/panel/finished">
                          {item.name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right">{item.quantity}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </ListCard>
        ) : null}
      </div>
    </section>
  );
}

function ListCard({ title, empty, children }: { title: string; empty: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        {children ?? <p className="px-6 text-sm text-muted-foreground">{empty}</p>}
      </CardContent>
    </Card>
  );
}

function RangeSelect({
  days,
  onChange,
}: {
  days: DashboardRangeDays;
  onChange: (days: DashboardRangeDays) => void;
}) {
  function handleChange(nextValue: string) {
    const next = Number(nextValue);
    if (next === 7 || next === 30 || next === 90 || next === 180) onChange(next);
  }

  return (
    <Field label="Periodo" htmlFor="dashboard-range" className="max-w-xs">
      <CatalogSelect
        id="dashboard-range"
        value={String(days)}
        onValueChange={handleChange}
        options={DASHBOARD_RANGE_DAYS.map((option) => ({
          value: String(option),
          label: `Últimos ${option} días`,
        }))}
      />
    </Field>
  );
}

function SalesChart({
  series,
  rangeDays,
}: {
  series: NonNullable<DashboardPayload["series"]>;
  rangeDays: DashboardRangeDays;
}) {
  const points = series.map((point) => ({
    date: point.date.slice(5),
    sales: Number(point.sales),
    expenses: Number(point.expenses),
    profit: Number(point.profit),
  }));
  return (
    <Card>
      <CardHeader>
        <CardTitle>{`Últimos ${rangeDays} días (acumulado)`}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-72 w-full">
          <LineChart
            style={{ width: "100%", height: "100%", aspectRatio: "1.618 / 1" }}
            responsive
            data={points}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="date" minTickGap={24} stroke="var(--muted-foreground)" />
            <YAxis width="auto" stroke="var(--muted-foreground)" />
            <Tooltip formatter={(value) => moneyLabel(Number(value ?? 0).toFixed(2))} />
            <Legend />
            <Line type="monotone" dataKey="sales" name="Ventas" stroke="var(--chart-sales)" dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="expenses" name="Gastos" stroke="var(--chart-expenses)" dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="profit" name="Utilidad" stroke="var(--chart-profit)" dot={false} isAnimationActive={false} />
          </LineChart>
        </div>
      </CardContent>
    </Card>
  );
}

function metricCards(dashboard: DashboardPayload): Array<{ label: string; value: string }> {
  const cards: Array<{ label: string; value: string }> = [];
  if (dashboard.metrics) {
    cards.push(
      { label: "Ventas", value: moneyLabel(dashboard.metrics.sales) },
      { label: "Gastos", value: moneyLabel(dashboard.metrics.expenses) },
      { label: "Utilidad", value: moneyLabel(dashboard.metrics.profit) },
    );
  }
  if (dashboard.pendingOrders) cards.push({ label: "Pedidos pendientes", value: String(dashboard.pendingOrders.total) });
  if (dashboard.maintenance) cards.push({ label: "Mantenimientos próximos", value: String(dashboard.maintenance.total) });
  if (dashboard.lowMaterials) cards.push({ label: "Materiales bajos", value: String(dashboard.lowMaterials.total) });
  if (dashboard.lowFinished) cards.push({ label: "Stock bajo", value: String(dashboard.lowFinished.total) });
  return cards;
}

function moneyLabel(value: string): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(value));
}

function todayInputValue(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}
