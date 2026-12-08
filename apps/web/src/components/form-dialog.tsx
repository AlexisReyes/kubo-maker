"use client";

import { PlusIcon } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type FormDialogProps = {
  triggerLabel?: string;
  trigger?: ReactNode;
  title: string;
  description?: string;
  submitLabel?: string;
  pendingLabel?: string;
  triggerVariant?: "default" | "outline";
  triggerSize?: "default" | "sm";
  showTriggerIcon?: boolean;
  children: ReactNode;
  onSubmit: (form: FormData) => Promise<boolean>;
};

export function FormDialog({
  triggerLabel,
  trigger,
  title,
  description,
  submitLabel = "Guardar",
  pendingLabel = "Guardando…",
  triggerVariant = "default",
  triggerSize = "default",
  showTriggerIcon = true,
  children,
  onSubmit,
}: FormDialogProps) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    try {
      const ok = await onSubmit(form);
      if (!ok) return;
      formElement.reset();
      setOpen(false);
    } catch {
      toast.error("No se pudo completar la acción.");
    } finally {
      setPending(false);
    }
  }

  function handleOpenChange(next: boolean) {
    if (pending && !next) return;
    setOpen(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" variant={triggerVariant} size={triggerSize}>
            {showTriggerIcon ? <PlusIcon /> : null}
            {triggerLabel}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(event) => void handleSubmit(event)}>
          <div className="grid gap-3">{children}</div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? pendingLabel : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
