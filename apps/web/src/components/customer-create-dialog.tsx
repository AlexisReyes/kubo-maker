"use client";

import { useRouter } from "next/navigation";
import { CatalogSelect } from "@/components/catalog-select";
import { Field } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { Input } from "@/components/ui/input";
import { mutate } from "@/lib/api";
import { notifyResult } from "@/lib/notify";

export const PROSPECTING_OPTIONS = [
  { value: "FACEBOOK", label: "Facebook" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "PERSONAL", label: "Personal" },
  { value: "OTHER", label: "Otro" },
] as const;

export const PROSPECTING_LABELS: Record<string, string> = Object.fromEntries(
  PROSPECTING_OPTIONS.map((option) => [option.value, option.label]),
);

export type CreatedCustomer = {
  id: string;
  name: string;
  isActive: boolean;
};

export function CustomerCreateDialog({
  onCreated,
  triggerVariant = "default",
}: {
  onCreated?: (customer: CreatedCustomer) => void;
  triggerVariant?: "default" | "outline";
}) {
  const router = useRouter();

  async function createCustomer(form: FormData) {
    const source = String(form.get("prospectingSource") ?? "").trim();
    const result = await mutate<CreatedCustomer>("/api/v1/customers", "POST", {
      name: form.get("name"),
      phone: form.get("phone") || null,
      email: form.get("email") || null,
      notes: form.get("notes") || null,
      prospectingSource: source === "" ? null : source,
    });
    if (!notifyResult(result, "Cliente creado.")) return false;
    if (result.payload) onCreated?.(result.payload);
    router.refresh();
    return true;
  }

  return (
    <FormDialog
      triggerLabel="Nuevo cliente"
      title="Nuevo cliente"
      description="Captura los datos del cliente."
      submitLabel="Crear cliente"
      triggerVariant={triggerVariant}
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
      <Field label="Fuente de prospección">
        <CatalogSelect
          name="prospectingSource"
          defaultValue=""
          options={[{ value: "", label: "Sin especificar" }, ...PROSPECTING_OPTIONS]}
        />
      </Field>
      <Field label="Notas">
        <Input name="notes" maxLength={5000} />
      </Field>
    </FormDialog>
  );
}
