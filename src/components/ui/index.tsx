import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

const VARIANTS = {
  primary: "bg-ink text-white hover:bg-ink/88",
  accent: "bg-straw text-ink hover:bg-[#f6d264]",
  outline: "border border-ink/25 bg-surface text-ink hover:border-ink",
  ghost: "text-ink hover:bg-ink/6",
  danger: "bg-danger text-white hover:bg-danger/88",
};
const SIZES = {
  sm: "min-h-9 px-3 text-sm",
  md: "min-h-11 px-4 text-[0.9375rem]",
  lg: "min-h-14 px-6 text-lg",
};
export type ButtonVariant = keyof typeof VARIANTS;
export type ButtonSize = keyof typeof SIZES;

/** Class string for links that look like buttons: <Link className={buttonClass("primary")}> */
export const buttonClass = (variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string) =>
  cn(
    "inline-flex items-center justify-center gap-2 rounded-ui font-semibold transition-colors select-none",
    "disabled:pointer-events-none disabled:opacity-45",
    VARIANTS[variant],
    SIZES[size],
    className,
  );

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

const field =
  "w-full rounded-ui border border-ink/25 bg-surface px-3 text-base text-ink placeholder:text-ink-soft/80 " +
  "focus:border-ink aria-invalid:border-danger disabled:bg-paper disabled:text-ink-soft";

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input className={cn(field, "min-h-11", className)} {...props} />
);
export const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <select className={cn(field, "min-h-11", className)} {...props} />
);
export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => (
  <textarea className={cn(field, "min-h-24 py-2.5", className)} {...props} />
);

/** A labelled control. The control sits inside the label, so no ids are needed. */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      {children}
      {hint && !error && <span className="mt-1.5 block text-sm text-ink-soft">{hint}</span>}
      {error && (
        <span role="alert" className="mt-1.5 block text-sm font-medium text-danger">
          {error}
        </span>
      )}
    </label>
  );
}

export const Card = ({ className, ...props }: ComponentProps<"div">) => (
  <div className={cn("rounded-xl border border-line bg-surface p-5", className)} {...props} />
);

const TONES = {
  neutral: "bg-ink/8 text-ink",
  ok: "bg-ok/12 text-ok",
  warn: "bg-warn/12 text-warn",
  danger: "bg-danger/10 text-danger",
  accent: "bg-straw/35 text-ink",
};
export const Badge = ({
  tone = "neutral",
  className,
  ...props
}: ComponentProps<"span"> & { tone?: keyof typeof TONES }) => (
  <span
    className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", TONES[tone], className)}
    {...props}
  />
);

export const Notice = ({ tone = "neutral", className, ...props }: ComponentProps<"p"> & { tone?: keyof typeof TONES }) => (
  <p
    role={tone === "danger" ? "alert" : "status"}
    className={cn("rounded-ui px-4 py-3 text-sm font-medium", TONES[tone], className)}
    {...props}
  />
);

export function PageHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-display text-2xl">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export const EmptyState = ({ title, children }: { title: ReactNode; children?: ReactNode }) => (
  <div className="rounded-xl border border-dashed border-ink/25 px-6 py-10 text-center">
    <p className="font-semibold">{title}</p>
    {children && <div className="mt-1.5 text-sm text-ink-soft">{children}</div>}
  </div>
);

/** Wrap rows in <thead>/<tbody>. Scrolls sideways on small screens. Right-align amounts with className="text-right tabular-nums". */
export const Table = ({ className, ...props }: ComponentProps<"table">) => (
  <div className="overflow-x-auto rounded-xl border border-line bg-surface">
    <table
      className={cn(
        "w-full text-left text-sm [&_td]:border-t [&_td]:border-line [&_td]:px-4 [&_td]:py-3",
        "[&_th]:px-4 [&_th]:py-3 [&_th]:text-xs [&_th]:font-semibold [&_th]:text-ink-soft",
        className,
      )}
      {...props}
    />
  </div>
);
