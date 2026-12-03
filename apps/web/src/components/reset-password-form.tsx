"use client";

import { PASSWORD_MIN_LENGTH } from "@kubo-maker/shared";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "../lib/auth-client";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(
    token ? null : "El enlace de recuperación no incluye un token.",
  );
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const { error: resetError } = await authClient.resetPassword({
      newPassword: String(form.get("password") ?? ""),
      token,
    });
    setPending(false);
    if (resetError) {
      setError(
        resetError.code === "PASSWORD_TOO_SHORT" || resetError.status === 400
          ? "La contraseña debe tener al menos 10 caracteres."
          : "El enlace de recuperación no es válido o expiró.",
      );
      return;
    }
    router.push("/login");
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      {error ? <p className="banner error">{error}</p> : null}
      <label>
        Nueva contraseña
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          required
        />
      </label>
      <button type="submit" disabled={pending || !token}>
        {pending ? "Guardando…" : "Guardar contraseña"}
      </button>
    </form>
  );
}
