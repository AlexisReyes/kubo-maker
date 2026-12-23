"use client";

import {
  BellIcon,
  CalculatorIcon,
  ClipboardListIcon,
  FactoryIcon,
  PackageCheckIcon,
  TruckIcon,
  FolderTreeIcon,
  HomeIcon,
  MenuIcon,
  PackageIcon,
  PrinterIcon,
  ReceiptIcon,
  ScrollTextIcon,
  ShoppingCartIcon,
  UsersIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";
import { LogoutButton } from "@/components/logout-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { isNavItemActive, type NavGroup } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const NAV_ICONS: Record<string, LucideIcon> = {
  home: HomeIcon,
  categories: FolderTreeIcon,
  products: PackageIcon,
  customers: UsersIcon,
  quotes: ClipboardListIcon,
  orders: ShoppingCartIcon,
  materials: PackageIcon,
  printers: PrinterIcon,
  maintenance: WrenchIcon,
  costs: ReceiptIcon,
  calculate: CalculatorIcon,
  production: FactoryIcon,
  finished: PackageCheckIcon,
  deliveries: TruckIcon,
  users: UsersIcon,
  audit: ScrollTextIcon,
  alerts: BellIcon,
};

type PanelNavProps = {
  groups: NavGroup[];
  userName: string;
  roleName: string;
  children: ReactNode;
};

function NavGroups({
  groups,
  pathname,
  onNavigate,
  className,
}: {
  groups: NavGroup[];
  pathname: string;
  onNavigate?: () => void;
  className?: string;
}) {
  return (
    <div className={cn("grid content-start gap-4", className)}>
      {groups.map((group) => (
        <section key={group.id} className="grid gap-1">
          {group.label ? (
            <p className="px-3 text-xs font-bold tracking-wide text-muted-foreground uppercase">{group.label}</p>
          ) : null}
          <div className="grid gap-0.5">
            {group.items.map((item) => {
              const active = isNavItemActive(pathname, item);
              const Icon = NAV_ICONS[item.id] ?? PackageIcon;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-md border-l-[3px] border-transparent px-3 py-2 text-sm font-bold text-foreground no-underline transition-colors",
                    "hover:bg-secondary/35",
                    active && "border-l-accent bg-secondary/45 text-primary",
                  )}
                >
                  <Icon className="size-4 shrink-0 opacity-80" aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function NavFooter({
  userName,
  roleName,
  showThemeToggle = false,
}: {
  userName: string;
  roleName: string;
  showThemeToggle?: boolean;
}) {
  return (
    <div className="grid shrink-0 gap-3 border-t border-border pt-3">
      <div className="grid gap-0.5 px-1">
        <strong className="text-sm">{userName}</strong>
        <span className="text-sm text-muted-foreground">{roleName}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {showThemeToggle ? <ThemeToggle /> : null}
        <LogoutButton />
      </div>
    </div>
  );
}

export function PanelNav({ groups, userName, roleName, children }: PanelNavProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex h-dvh max-h-dvh w-full flex-col overflow-x-clip md:grid md:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]">
      <header className="flex w-full shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:hidden">
        <BrandMark size="mobile" />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="min-h-11">
                <MenuIcon />
                Menú
              </Button>
            </SheetTrigger>
            <SheetContent
              side="left"
              className="flex h-dvh max-h-dvh w-[min(16.5rem,88vw)] flex-col gap-0 overflow-hidden p-0"
            >
              <SheetHeader className="shrink-0 gap-2 border-b border-border p-4 text-left">
                <SheetTitle className="sr-only">Navegación principal</SheetTitle>
                <div className="grid justify-items-start gap-2">
                  <BrandMark size="nav" priority />
                  <p className="text-sm font-bold tracking-wide text-primary uppercase">Kubo Maker</p>
                </div>
              </SheetHeader>
              <NavGroups
                groups={groups}
                pathname={pathname}
                onNavigate={() => setOpen(false)}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4"
              />
              <div className="shrink-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <NavFooter userName={userName} roleName={roleName} />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </header>

      <aside
        className="hidden h-dvh max-h-dvh min-h-0 flex-col gap-4 overflow-hidden border-r border-border bg-card p-4 md:sticky md:top-0 md:flex"
        aria-label="Navegación principal"
      >
        <div className="grid shrink-0 justify-items-start gap-2">
          <BrandMark size="nav" priority />
          <p className="text-sm font-bold tracking-wide text-primary uppercase">Kubo Maker</p>
        </div>
        <NavGroups
          groups={groups}
          pathname={pathname}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        />
        <Separator className="shrink-0" />
        <NavFooter userName={userName} roleName={roleName} showThemeToggle />
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5">{children}</main>
      </div>
    </div>
  );
}
