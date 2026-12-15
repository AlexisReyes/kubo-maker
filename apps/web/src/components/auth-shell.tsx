import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="relative grid min-h-dvh place-items-center px-5 py-8">
      <div className="absolute top-4 right-4 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)]">
        <ThemeToggle />
      </div>
      {children}
    </main>
  );
}
