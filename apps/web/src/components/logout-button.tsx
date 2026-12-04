"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onLogout() {
    setPending(true);
    await authClient.signOut();
    setPending(false);
    router.push("/login");
    router.refresh();
  }

  return (
    <Button type="button" variant="outline" disabled={pending} onClick={() => void onLogout()}>
      {pending ? "Saliendo…" : "Cerrar sesión"}
    </Button>
  );
}
