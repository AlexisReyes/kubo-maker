"use client";

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { Toaster as Sonner, toast, useSonner, type ToasterProps } from "sonner";
import { useTheme } from "@/components/theme-provider";

const Toaster = ({ toastOptions, ...props }: ToasterProps) => {
  const { resolvedTheme } = useTheme();
  const { toasts } = useSonner();
  const toastsRef = useRef(toasts);
  toastsRef.current = toasts;

  useEffect(() => {
    function dismissClickedToast(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[data-close-button], [data-button], [data-cancel]")) return;
      const toastNode = target.closest("[data-sonner-toast]");
      if (!(toastNode instanceof HTMLElement)) return;
      const index = Number(toastNode.dataset.index);
      const current = toastsRef.current[index];
      if (!current) return;
      toast.dismiss(current.id);
    }

    document.addEventListener("click", dismissClickedToast);
    return () => document.removeEventListener("click", dismissClickedToast);
  }, []);

  return (
    <Sonner
      theme={resolvedTheme}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        ...toastOptions,
        className: ["cursor-pointer", toastOptions?.className].filter(Boolean).join(" "),
      }}
      {...props}
    />
  );
};

export { Toaster };
