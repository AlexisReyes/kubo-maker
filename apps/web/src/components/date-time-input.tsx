"use client";

import type { ComponentProps, MouseEvent } from "react";
import { Input } from "@/components/ui/input";

export function DateTimeInput({ onClick, type = "date", ...props }: ComponentProps<typeof Input>) {
  function handleClick(event: MouseEvent<HTMLInputElement>) {
    onClick?.(event);
    if (event.defaultPrevented || props.disabled || props.readOnly) return;
    try {
      event.currentTarget.showPicker();
    } catch {
      // Some browsers reject showPicker when it is already open or unsupported.
    }
  }

  return <Input {...props} type={type} onClick={handleClick} />;
}
