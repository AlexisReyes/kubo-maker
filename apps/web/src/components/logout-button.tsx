"use client";

import { useRouter } from "next/navigation";
import { authClient } from "../lib/auth-client";

export function LogoutButton() {
  const router = useRouter();

  async function logout() {
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <button type="button" className="secondary" onClick={() => void logout()}>
      Cerrar sesión
    </button>
  );
}
