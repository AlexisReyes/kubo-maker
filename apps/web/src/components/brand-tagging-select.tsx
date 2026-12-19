"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function BrandTaggingSelect({ brands, name = "brand" }: { brands: string[]; name?: string }) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const trimmed = query.trim();
  const matches = useMemo(() => {
    const term = trimmed.toLowerCase();
    if (!term) return brands;
    return brands.filter((brand) => brand.toLowerCase().includes(term));
  }, [brands, trimmed]);
  const exactMatch = brands.some((brand) => brand.toLowerCase() === trimmed.toLowerCase());
  const canCreate = trimmed.length > 0 && !exactMatch;
  const options = canCreate ? [...matches, trimmed] : matches;

  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    function resetBrand() {
      setQuery("");
      setOpen(false);
      setActiveIndex(0);
    }
    form.addEventListener("reset", resetBrand);
    return () => form.removeEventListener("reset", resetBrand);
  }, []);

  function choose(brand: string) {
    setQuery(brand);
    setOpen(false);
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <input type="hidden" name={name} value={trimmed} />
      <Popover.Anchor asChild>
        <div>
          <Input
            ref={inputRef}
            id="material-brand"
            value={query}
            maxLength={100}
            autoComplete="off"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              setActiveIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setOpen(true);
                setActiveIndex((index) => Math.min(index + 1, Math.max(options.length - 1, 0)));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex((index) => Math.max(index - 1, 0));
              } else if (event.key === "Enter" && open && options[activeIndex]) {
                event.preventDefault();
                choose(options[activeIndex]);
              } else if (event.key === "Escape") {
                setOpen(false);
              }
            }}
          />
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          className="z-[60] w-[var(--radix-popper-anchor-width)] rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => {
            if (event.target instanceof Node && inputRef.current?.contains(event.target)) {
              event.preventDefault();
            }
          }}
          onFocusOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            if (event.target instanceof Node && inputRef.current?.contains(event.target)) {
              event.preventDefault();
            }
          }}
        >
          <div id={listId} role="listbox" className="max-h-48 overflow-y-auto">
            {matches.map((brand, index) => (
              <button
                key={brand}
                type="button"
                role="option"
                aria-selected={brand === trimmed}
                className={cn(
                  "w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground",
                  index === activeIndex && "bg-accent text-accent-foreground",
                )}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(brand)}
              >
                {brand}
              </button>
            ))}
            {canCreate ? (
              <button
                type="button"
                role="option"
                aria-selected={false}
                className={cn(
                  "w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground",
                  activeIndex === matches.length && "bg-accent text-accent-foreground",
                )}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(trimmed)}
              >
                Crear “{trimmed}”
              </button>
            ) : null}
            {options.length === 0 ? (
              <p className="px-2 py-1.5 text-sm text-muted-foreground">Escribe una marca.</p>
            ) : null}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
