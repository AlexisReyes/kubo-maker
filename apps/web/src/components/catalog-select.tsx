"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type CatalogOption = {
  value: string;
  label: string;
};

const FILTER_PLACEHOLDER = "Escribe para filtrar…";
const REQUIRED_MESSAGE = "Selecciona una opción.";

function labelFor(options: CatalogOption[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? "";
}

export function CatalogSelect({
  options,
  name,
  id,
  required = false,
  disabled = false,
  defaultValue = "",
  value,
  onValueChange,
  placeholder = FILTER_PLACEHOLDER,
  "aria-label": ariaLabel,
  className,
}: {
  options: CatalogOption[];
  name?: string;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  "aria-label"?: string;
  className?: string;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const isControlled = value !== undefined;
  const [open, setOpen] = useState(false);
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const selectedValue = isControlled ? value : uncontrolledValue;
  const selectedLabel = labelFor(options, selectedValue);
  const [query, setQuery] = useState(selectedLabel);
  const [activeIndex, setActiveIndex] = useState(0);

  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    const browsing = term.length === 0 || term === selectedLabel.trim().toLowerCase();
    if (browsing) return options;
    return options.filter((option) => option.label.toLowerCase().includes(term));
  }, [options, query, selectedLabel]);

  useEffect(() => {
    if (!isControlled || open) return;
    setQuery(labelFor(options, value));
  }, [isControlled, open, options, value]);

  useEffect(() => {
    if (isControlled) return;
    if (options.some((option) => option.value === uncontrolledValue)) return;
    const fallback = options.some((option) => option.value === defaultValue)
      ? defaultValue
      : (options[0]?.value ?? "");
    setUncontrolledValue(fallback);
    setQuery(labelFor(options, fallback));
  }, [defaultValue, isControlled, options, uncontrolledValue]);

  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form || isControlled) return;
    function resetSelect() {
      setUncontrolledValue(defaultValue);
      setQuery(labelFor(options, defaultValue));
      setOpen(false);
      setActiveIndex(0);
    }
    form.addEventListener("reset", resetSelect);
    return () => form.removeEventListener("reset", resetSelect);
  }, [defaultValue, isControlled, options]);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.setCustomValidity(required && selectedValue === "" ? REQUIRED_MESSAGE : "");
  }, [required, selectedValue]);

  function restoreQuery() {
    setQuery(selectedLabel);
    setActiveIndex(0);
  }

  function choose(option: CatalogOption) {
    if (!isControlled) setUncontrolledValue(option.value);
    setQuery(option.label);
    setOpen(false);
    setActiveIndex(0);
    onValueChange?.(option.value);
  }

  function chooseActive() {
    const option = matches[activeIndex];
    if (option) choose(option);
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) restoreQuery();
      }}
    >
      {name ? <input type="hidden" name={name} value={selectedValue} /> : null}
      <Popover.Anchor asChild>
        <div className={cn("relative w-full min-w-0", className)}>
          <Input
            ref={inputRef}
            id={id}
            value={query}
            disabled={disabled}
            required={required}
            placeholder={placeholder}
            autoComplete="off"
            role="combobox"
            aria-label={ariaLabel}
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-required={required || undefined}
            onFocus={() => {
              setOpen(true);
              inputRef.current?.select();
            }}
            onClick={() => setOpen(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              setActiveIndex(0);
            }}
            onBlur={() => restoreQuery()}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setOpen(true);
                setActiveIndex((index) => Math.min(index + 1, Math.max(matches.length - 1, 0)));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex((index) => Math.max(index - 1, 0));
              } else if (event.key === "Enter" && open) {
                event.preventDefault();
                chooseActive();
              } else if (event.key === "Escape") {
                setOpen(false);
                restoreQuery();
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
            {matches.map((option, index) => (
              <button
                key={`${option.value}:${option.label}`}
                type="button"
                role="option"
                aria-selected={option.value === selectedValue}
                className={cn(
                  "w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground",
                  index === activeIndex && "bg-accent text-accent-foreground",
                )}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >
                {option.label}
              </button>
            ))}
            {matches.length === 0 ? (
              <p className="px-2 py-1.5 text-sm text-muted-foreground">Sin coincidencias.</p>
            ) : null}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
