"use client";

import { useState, type FormEvent } from "react";
import { authClient } from "../lib/auth-client";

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
      <p className="banner">
        Si la cuenta existe, preparamos instrucciones de recuperación. En este entorno local el
        enlace queda en el adaptador simulado y no se envía un correo real.
      </p>
    );
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      {error ? <p className="banner error">{error}</p> : null}
      <label>
        Correo
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <button type="submit" disabled={pending}>
        {pending ? "Enviando…" : "Solicitar recuperación"}
      </button>
    </form>
  );
}
