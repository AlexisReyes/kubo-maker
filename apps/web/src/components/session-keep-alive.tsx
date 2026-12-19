"use client";

import { useEffect } from "react";
import { authClient } from "@/lib/auth-client";

export function SessionKeepAlive() {
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      void authClient.getSession();
    };

    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  return null;
}
