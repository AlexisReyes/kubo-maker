"use client";

import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type SortDirection = "asc" | "desc";

export function SortableTableHead({
  label,
  active,
  direction,
  onSort,
  className,
}: {
  label: string;
  active: boolean;
  direction: SortDirection;
  onSort: () => void;
  className?: string;
}) {
  const Icon = !active ? ArrowUpDownIcon : direction === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <TableHead className={className} aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        className={cn(
          "inline-flex items-center gap-1 font-medium hover:text-foreground",
          active ? "text-foreground" : "text-muted-foreground",
        )}
        onClick={onSort}
        aria-label={`Ordenar por ${label}${active ? `, ${direction === "asc" ? "ascendente" : "descendente"}` : ""}`}
      >
        {label}
        <Icon className="size-3.5" aria-hidden />
      </button>
    </TableHead>
  );
}

export function toggleSort<T extends string>(
  currentKey: T,
  currentDirection: SortDirection,
  nextKey: T,
): { key: T; direction: SortDirection } {
  if (currentKey === nextKey) {
    return { key: nextKey, direction: currentDirection === "asc" ? "desc" : "asc" };
  }
  return { key: nextKey, direction: "asc" };
}

export function compareNullableNumber(left: string | null, right: string | null, direction: SortDirection): number {
  const leftMissing = left === null || left === "";
  const rightMissing = right === null || right === "";
  if (leftMissing && rightMissing) return 0;
  if (leftMissing) return 1;
  if (rightMissing) return -1;
  const delta = Number(left) - Number(right);
  return direction === "asc" ? delta : -delta;
}

export function compareText(left: string, right: string, direction: SortDirection): number {
  const result = left.localeCompare(right, "es", { sensitivity: "base" });
  return direction === "asc" ? result : -result;
}
