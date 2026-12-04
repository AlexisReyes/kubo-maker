"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState, type ReactNode } from "react";
import { isNavItemActive, type NavGroup } from "../lib/navigation";
import { BrandMark } from "./brand-mark";
import { LogoutButton } from "./logout-button";

type PanelNavProps = {
  groups: NavGroup[];
  userName: string;
  roleName: string;
  children: ReactNode;
};

export function PanelNav({ groups, userName, roleName, children }: PanelNavProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [isNarrow, setIsNarrow] = useState(false);
  const navId = useId();
  const drawerHidden = isNarrow && !open;

  useEffect(() => {
    if (pathname) setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsNarrow(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      {open ? (
        <button type="button" className="panel-backdrop" aria-label="Cerrar menú" onClick={() => setOpen(false)} />
      ) : null}
      <div className="shell shell--panel" data-nav-open={open ? "true" : "false"}>
        <header className="panel-mobile-bar">
          <BrandMark size="mobile" />
          <button
            type="button"
            className="secondary"
            aria-expanded={open}
            aria-controls={navId}
            onClick={() => setOpen((current) => !current)}
          >
            Menú
          </button>
        </header>

        <aside
          id={navId}
          className="panel-nav"
          aria-label="Navegación principal"
          aria-hidden={drawerHidden || undefined}
          inert={drawerHidden || undefined}
        >
          <div className="panel-nav__brand">
            <BrandMark size="nav" priority />
            <p className="eyebrow">Kubo Maker</p>
          </div>

          <div className="panel-nav__groups">
            {groups.map((group) => (
              <section key={group.id} className="nav-group">
                {group.label ? <p className="nav-group__label">{group.label}</p> : null}
                <div className="nav-group__links">
                  {group.items.map((item) => {
                    const active = isNavItemActive(pathname, item);
                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        className="nav-link"
                        aria-current={active ? "page" : undefined}
                        onClick={() => setOpen(false)}
                        tabIndex={drawerHidden ? -1 : undefined}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          <div className="panel-nav__footer">
            <div className="panel-nav__user">
              <strong>{userName}</strong>
              <span className="meta">{roleName}</span>
            </div>
            <LogoutButton />
          </div>
        </aside>

        <div className="panel-main">
          <main className="content">{children}</main>
        </div>
      </div>
    </>
  );
}
