"use client";

import { ALERT_MINIMUM_MAX, MAINTENANCE_SOON_DAYS_MAX } from "@kubo-maker/shared";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { mutate } from "@/lib/api";

export type AlertSettingsPayload = {
  finishedStock: {
    defaultMinimum: number;
    minimum: number | null;
    categories: Array<{ id: string; name: string; minimum: number | null }>;
  } | null;
  materials: { defaultMinimumGrams: number; minimumGrams: number | null } | null;
  maintenance: { defaultSoonDays: { weekly: number; longer: number }; soonDays: number | null } | null;
};

export function AlertSettingsAdmin({ settings }: { settings: AlertSettingsPayload }) {
  const { finishedStock, materials, maintenance } = settings;
  return (
    <section className="grid gap-4">
      <PageHeader
        title="Alertas"
        description="Ajusta cuándo aparecen las alertas del panel. Un campo vacío usa el valor por defecto."
      />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {finishedStock ? (
          <SettingsCard
            // Remount after a refresh so the inputs never keep values older than the saved ones.
            key={JSON.stringify(finishedStock)}
            title="Stock bajo"
            description="Avisa cuando la existencia libre de un producto queda por debajo del mínimo."
            path="/api/v1/alerts/settings/finished-stock"
            body={(form) => ({
              minimum: optionalNumber(form, "minimum"),
              // Only send edited categories, so a stale form does not revert changes made elsewhere.
              categories: finishedStock.categories.flatMap((category) => {
                const minimum = optionalNumber(form, `category-${category.id}`);
                return minimum === category.minimum ? [] : [{ categoryId: category.id, minimum }];
              }),
            })}
          >
            <NumberField
              name="minimum"
              label="Cantidad mínima general"
              value={finishedStock.minimum}
              placeholder={String(finishedStock.defaultMinimum)}
              max={ALERT_MINIMUM_MAX}
            />
            {finishedStock.categories.length > 0 ? (
              <fieldset className="grid gap-3 sm:grid-cols-2">
                <legend className="mb-2 text-sm text-muted-foreground">
                  Mínimo por categoría. Vacío usa la cantidad general.
                </legend>
                {finishedStock.categories.map((category) => (
                  <NumberField
                    key={category.id}
                    name={`category-${category.id}`}
                    label={category.name}
                    value={category.minimum}
                    placeholder="General"
                    max={ALERT_MINIMUM_MAX}
                  />
                ))}
              </fieldset>
            ) : null}
          </SettingsCard>
        ) : null}

        {materials ? (
          <SettingsCard
            title="Materiales bajos"
            description="Avisa cuando a un material le quedan menos gramos que el mínimo."
            path="/api/v1/alerts/settings/materials"
            body={(form) => ({ minimumGrams: optionalNumber(form, "minimumGrams") })}
          >
            <NumberField
              name="minimumGrams"
              label="Gramos mínimos"
              value={materials.minimumGrams}
              placeholder={String(materials.defaultMinimumGrams)}
              max={ALERT_MINIMUM_MAX}
            />
          </SettingsCard>
        ) : null}

        {maintenance ? (
          <SettingsCard
            title="Mantenimientos próximos"
            description="Días de anticipación para las tareas por calendario. Las tareas por rollos no cambian."
            path="/api/v1/alerts/settings/maintenance"
            body={(form) => ({ soonDays: optionalNumber(form, "soonDays") })}
          >
            <NumberField
              name="soonDays"
              label="Días antes del vencimiento"
              value={maintenance.soonDays}
              placeholder="Por defecto"
              hint={`Por defecto: ${maintenance.defaultSoonDays.weekly} días en tareas semanales y ${maintenance.defaultSoonDays.longer} en las demás. En las tareas semanales se aplican como máximo 6 días.`}
              max={MAINTENANCE_SOON_DAYS_MAX}
            />
          </SettingsCard>
        ) : null}
      </div>
    </section>
  );
}

function SettingsCard({
  title,
  description,
  path,
  body,
  children,
}: {
  title: string;
  description: string;
  path: string;
  body: (form: FormData) => unknown;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      const result = await mutate(path, "PUT", body(form));
      if (!result.ok) {
        toast.error(result.error ?? "No se pudo guardar la configuración.");
        return;
      }
      toast.success("Configuración guardada.");
      router.refresh();
    } catch {
      toast.error("No se pudo guardar la configuración.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="grid gap-4" onSubmit={(event) => void handleSubmit(event)}>
          {children}
          <Button type="submit" className="justify-self-start" disabled={pending}>
            {pending ? "Guardando…" : "Guardar"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function NumberField({
  name,
  label,
  value,
  placeholder,
  hint,
  max,
}: {
  name: string;
  label: string;
  value: number | null;
  placeholder: string;
  hint?: string;
  max: number;
}) {
  const id = `alert-${name}`;
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Input
        id={id}
        name={name}
        type="number"
        inputMode="numeric"
        min="0"
        max={max}
        step="1"
        defaultValue={value ?? ""}
        placeholder={placeholder}
      />
    </Field>
  );
}

function optionalNumber(form: FormData, name: string): number | null {
  const value = String(form.get(name) ?? "").trim();
  return value === "" ? null : Number(value);
}
