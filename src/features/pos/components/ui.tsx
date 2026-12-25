"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { Input as BaseInput, Notice, Select as BaseSelect } from "@/components/ui";
import { cn } from "@/lib/cn";
import { posButton, type ButtonLook } from "../look";

export function Button({ variant, className, type = "button", ...props }: ComponentProps<"button"> & { variant?: ButtonLook }) {
  return <button type={type} className={posButton(variant, className)} {...props} />;
}
export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <BaseInput className={cn("min-h-12 rounded-xl border-ink/15", className)} {...props} />
);
export const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <BaseSelect className={cn("min-h-12 rounded-xl border-ink/15", className)} {...props} />
);

/** A whole-rupiah field that shows thousands separators while typing. */
export function MoneyInput({ id, value, onChange, autoFocus }: { id: string; value: number | null; onChange: (n: number | null) => void; autoFocus?: boolean }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-soft">Rp</span>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder="0"
        className="pl-11 tabular-nums"
        value={value === null ? "" : value.toLocaleString("id-ID")}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
          onChange(digits ? Number(digits) : null);
        }}
      />
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[92dvh] w-[min(30rem,94vw)] overflow-y-auto rounded-2xl bg-surface p-6 text-ink backdrop:bg-ink/40"
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        <Button variant="ghost" aria-label="Close" className="-mr-3 size-12 px-0" onClick={onClose}><X className="size-5" strokeWidth={1.75} /></Button>
      </div>
      {children}
    </dialog>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <Notice tone="danger" className="rounded-xl">{children}</Notice>;
}
