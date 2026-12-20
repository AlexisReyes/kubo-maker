"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CatalogSelect } from "@/components/catalog-select";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

type Settings = {
  id: string;
  electricityPriceKwh: string;
  laborRateHour: string;
  globalWastePercentage: string;
  defaultMargin: string;
  roundingMode: string;
  effectiveFrom: string;
};

type Margin = {
  id: string;
  scopeType: string;
  label: string;
  marginPercentage: string;
  effectiveFrom: string;
};

type Option = { id: string; name: string };

const roundingLabel: Record<string, string> = {
  INTEGER: "Pesos enteros",
  MULTIPLE_OF_5: "Múltiplos de 5",
  MULTIPLE_OF_10: "Múltiplos de 10",
};

export function CostsAdmin({
  current,
  history,
  margins,
  categories,
  products,
  variants,
  canManage,
}: {
  current: Settings | null;
  history: Settings[];
  margins: Margin[];
  categories: Option[];
  products: Option[];
  variants: Option[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [scope, setScope] = useState("CATEGORY");
  const options = scope === "PRODUCT" ? products : scope === "VARIANT" ? variants : categories;

  async function saveSettings(form: FormData) {
    const result = await mutate("/api/v1/costs/settings", "POST", {
      electricityPriceKwh: form.get("electricityPriceKwh"),
      laborRateHour: form.get("laborRateHour"),
      globalWastePercentage: form.get("globalWastePercentage"),
      defaultMargin: form.get("defaultMargin"),
      roundingMode: form.get("roundingMode"),
    });
    if (!notifyResult(result, "Configuración publicada.")) return false;
    router.refresh();
    return true;
  }

  async function saveMargin(form: FormData) {
    const scopeId = String(form.get("scopeId") ?? "");
    const body =
      scope === "PRODUCT"
        ? { scopeType: "PRODUCT", productId: scopeId, marginPercentage: form.get("marginPercentage") }
        : scope === "VARIANT"
          ? { scopeType: "VARIANT", variantId: scopeId, marginPercentage: form.get("marginPercentage") }
          : { scopeType: "CATEGORY", categoryId: scopeId, marginPercentage: form.get("marginPercentage") };
    const result = await mutate("/api/v1/costs/margins", "POST", body);
    if (!notifyResult(result, "Margen guardado.")) return false;
    router.refresh();
    return true;
  }

  return (
    <section className="grid gap-4">
      <PageHeader
        title="Costos"
        actions={
          canManage ? (
            <>
              <FormDialog
                triggerLabel="Nueva configuración"
                title="Nueva configuración"
                description="No modifica cálculos anteriores. El precio de venta del catálogo tampoco cambia."
                submitLabel="Publicar configuración"
                onSubmit={saveSettings}
              >
                <Field label="Energía ($/kWh)">
                  <Input
                    name="electricityPriceKwh"
                    type="number"
                    min="0"
                    step="0.0001"
                    required
                    defaultValue={current?.electricityPriceKwh}
                  />
                </Field>
                <Field
                  label="Mano de obra ($/h)"
                  hint="Costo de una hora de trabajo manual. Se multiplica por las horas manuales del cálculo."
                >
                  <Input
                    name="laborRateHour"
                    type="number"
                    min="0"
                    step="0.0001"
                    required
                    defaultValue={current?.laborRateHour}
                  />
                </Field>
                <Field
                  label="Desperdicio global %"
                  hint="Porcentaje de material que se pierde. 10 equivale a 10%. El porcentaje del material lo reemplaza cuando existe."
                >
                  <Input
                    name="globalWastePercentage"
                    type="number"
                    min="0"
                    step="0.0001"
                    required
                    defaultValue={current?.globalWastePercentage ?? "0"}
                  />
                </Field>
                <Field
                  label="Margen objetivo %"
                  hint="Porcentaje del precio de venta. Se usa cuando no hay un margen de variante, producto o categoría."
                >
                  <Input
                    name="defaultMargin"
                    type="number"
                    min="0"
                    max="99.9999"
                    step="0.0001"
                    required
                    defaultValue={current?.defaultMargin}
                  />
                </Field>
                <Field label="Redondeo">
                  <CatalogSelect
                    name="roundingMode"
                    defaultValue={current?.roundingMode ?? "INTEGER"}
                    options={[
                      { value: "INTEGER", label: "Pesos enteros" },
                      { value: "MULTIPLE_OF_5", label: "Múltiplos de 5" },
                      { value: "MULTIPLE_OF_10", label: "Múltiplos de 10" },
                    ]}
                  />
                </Field>
              </FormDialog>
              <FormDialog
                triggerLabel="Margen específico"
                title="Margen específico"
                submitLabel="Guardar margen"
                onSubmit={saveMargin}
              >
                <Field label="Alcance">
                  <CatalogSelect
                    name="scopeType"
                    value={scope}
                    onValueChange={setScope}
                    options={[
                      { value: "CATEGORY", label: "Categoría" },
                      { value: "PRODUCT", label: "Producto" },
                      { value: "VARIANT", label: "Variante" },
                    ]}
                  />
                </Field>
                <Field label="Registro">
                  <CatalogSelect
                    key={scope}
                    name="scopeId"
                    required
                    defaultValue={options[0]?.id ?? ""}
                    options={options.map((option) => ({ value: option.id, label: option.name }))}
                  />
                </Field>
                <Field label="Margen %">
                  <Input name="marginPercentage" type="number" min="0" max="99.9999" step="0.0001" required />
                </Field>
              </FormDialog>
            </>
          ) : null
        }
      />

      <Alert>
        <AlertDescription>
          {current ? (
            <>
              Vigente desde {new Date(current.effectiveFrom).toLocaleString("es-MX")}: energía $
              {current.electricityPriceKwh}/kWh · mano de obra ${current.laborRateHour}/h · desperdicio{" "}
              {current.globalWastePercentage}% · margen {current.defaultMargin}% ·{" "}
              {roundingLabel[current.roundingMode] ?? current.roundingMode}
            </>
          ) : (
            "Todavía no hay una configuración de costos."
          )}
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Márgenes</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {margins.length === 0 ? (
            <div className="px-6 pb-6">
              <EmptyState message="Sin márgenes específicos." />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Alcance</TableHead>
                  <TableHead>Registro</TableHead>
                  <TableHead>Margen</TableHead>
                  <TableHead>Desde</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {margins.map((margin) => (
                  <TableRow key={margin.id}>
                    <TableCell>{margin.scopeType}</TableCell>
                    <TableCell>{margin.label}</TableCell>
                    <TableCell>{margin.marginPercentage}%</TableCell>
                    <TableCell>{new Date(margin.effectiveFrom).toLocaleString("es-MX")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Historial de configuración</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {history.length === 0 ? (
            <div className="px-6 pb-6">
              <EmptyState message="Sin historial." />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Desde</TableHead>
                  <TableHead>$/kWh</TableHead>
                  <TableHead>Mano de obra</TableHead>
                  <TableHead>Desperdicio</TableHead>
                  <TableHead>Margen</TableHead>
                  <TableHead>Redondeo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{new Date(item.effectiveFrom).toLocaleString("es-MX")}</TableCell>
                    <TableCell>{item.electricityPriceKwh}</TableCell>
                    <TableCell>{item.laborRateHour}</TableCell>
                    <TableCell>{item.globalWastePercentage}%</TableCell>
                    <TableCell>{item.defaultMargin}%</TableCell>
                    <TableCell>{roundingLabel[item.roundingMode] ?? item.roundingMode}</TableCell>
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
