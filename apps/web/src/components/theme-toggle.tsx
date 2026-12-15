"use client";

import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { THEME_OPTIONS, type ThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";

const ICONS: Record<ThemePreference, typeof SunIcon> = {
  light: SunIcon,
  dark: MoonIcon,
  system: MonitorIcon,
};

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();

  function cycleTheme() {
    const index = THEME_OPTIONS.findIndex((option) => option.value === theme);
    const next = THEME_OPTIONS[(index + 1) % THEME_OPTIONS.length] ?? THEME_OPTIONS[0];
    setTheme(next.value);
  }

  const current = THEME_OPTIONS.find((option) => option.value === theme) ?? THEME_OPTIONS[2];
  const Icon = ICONS[current.value];

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className={cn("min-h-11 min-w-11", className)}
      onClick={cycleTheme}
      aria-label={`Cambiar tema (actual: ${current.label})`}
      title={`Tema: ${current.label}`}
    >
      <Icon aria-hidden />
    </Button>
  );
}
