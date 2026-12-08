"use client";

import {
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
}: {
  groups: NavGroup[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="grid flex-1 content-start gap-4">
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

function NavFooter({ userName, roleName }: { userName: string; roleName: string }) {
  return (
    <div className="grid gap-3 border-t border-border pt-3">
      <div className="grid gap-0.5 px-1">
        <strong className="text-sm">{userName}</strong>
        <span className="text-sm text-muted-foreground">{roleName}</span>
      </div>
      <LogoutButton />
    </div>
  );
}

export function PanelNav({ groups, userName, roleName, children }: PanelNavProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen md:grid md:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-3 md:hidden">
        <BrandMark size="mobile" />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button type="button" variant="outline" size="sm">
              <MenuIcon />
              Menú
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[min(16.5rem,88vw)] gap-4 p-4">
            <SheetHeader className="p-0 text-left">
              <SheetTitle className="sr-only">Navegación principal</SheetTitle>
              <div className="grid justify-items-start gap-2">
                <BrandMark size="nav" priority />
                <p className="text-sm font-bold tracking-wide text-primary uppercase">Kubo Maker</p>
              </div>
            </SheetHeader>
            <NavGroups groups={groups} pathname={pathname} onNavigate={() => setOpen(false)} />
            <NavFooter userName={userName} roleName={roleName} />
          </SheetContent>
        </Sheet>
      </header>

      <aside className="hidden min-h-screen flex-col gap-4 border-r border-border bg-card p-4 md:flex" aria-label="Navegación principal">
        <div className="grid justify-items-start gap-2">
          <BrandMark size="nav" priority />
          <p className="text-sm font-bold tracking-wide text-primary uppercase">Kubo Maker</p>
        </div>
        <NavGroups groups={groups} pathname={pathname} />
        <Separator />
        <NavFooter userName={userName} roleName={roleName} />
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <main className="flex-1 p-3 sm:p-5">{children}</main>
      </div>
    </div>
  );
}
