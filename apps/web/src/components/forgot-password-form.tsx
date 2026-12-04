"use client";

import { useState, type FormEvent } from "react";
import { Field } from "@/components/field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

export function ForgotPasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const { error: resetError } = await authClient.requestPasswordReset({
      email: String(form.get("email") ?? ""),
      redirectTo: "/reset-password",
    });
    setPending(false);
    if (resetError) {
      setError("No se pudo solicitar la recuperación. Inténtalo de nuevo.");
      return;
    }
    setAccepted(true);
  }

  if (accepted) {
    return (
      <Alert>
        <AlertDescription>
          Si la cuenta existe, preparamos instrucciones de recuperación. En este entorno local el
          enlace queda en el adaptador simulado y no se envía un correo real.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <form className="grid gap-4" onSubmit={onSubmit}>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Field label="Correo">
        <Input name="email" type="email" autoComplete="username" required />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Enviando…" : "Solicitar recuperación"}
      </Button>
    </form>
  );
}
