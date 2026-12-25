import Link from "next/link";
import type { ReactNode } from "react";

export const inputCls =
  "w-full min-h-10 rounded-xl border border-ink/15 bg-surface px-3 py-2 text-sm text-ink outline-none transition-colors hover:border-ink/30 focus:border-ink focus:ring-1 focus:ring-ink disabled:bg-paper";
export const btn =
  "inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-ink px-4 text-sm font-semibold transition-colors text-white hover:bg-ink/88 disabled:opacity-50";
export const btnGhost =
  "inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-ink/15 bg-surface px-3 text-sm font-medium text-ink transition-colors hover:bg-ink/5 disabled:opacity-50";

export function PageHeader({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {sub && <p className="mt-1 text-sm text-ink-soft">{sub}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
export function Card({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-xl border border-line bg-surface p-5 lg:p-6 ${className}`}>
      {title && (
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
/** Headline numbers side by side in one panel, split by hairlines. */
export function Stats({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line xl:grid-cols-4">{children}</div>;
}
export function Stat({ label, value, hint }: { label: string; value: string; hint?: ReactNode }) {
  return (
    <div className="min-w-0 bg-surface p-4 lg:px-6 lg:py-5">
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="mt-1.5 whitespace-nowrap text-base font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}
export type Column = { label: string; right?: boolean };
export function Table({ cols, rows, empty }: { cols: (string | Column)[]; rows: { key: string; cells: ReactNode[] }[]; empty: string }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-ink-soft">{empty}</p>;
  const cs = cols.map((c) => (typeof c === "string" ? { label: c } : c)) as Column[];
  return (
    <div className="overflow-x-auto">
      <table className={`w-full text-sm ${cs.length > 4 ? "min-w-[40rem]" : ""}`}>
        <thead>
          <tr className="border-b border-line text-left text-xs text-ink-soft">
            {cs.map((c, i) => (
              <th key={i} className={`whitespace-nowrap py-2 pr-4 font-medium last:pr-0 ${c.right ? "text-right" : ""}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line/70 last:border-0">
              {r.cells.map((cell, i) => (
                <td key={i} className={`py-3 pr-4 align-middle last:pr-0 ${cs[i]?.right ? "whitespace-nowrap text-right tabular-nums" : ""}`}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-soft">{hint}</span>}
    </label>
  );
}
export function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 accent-ink" /> {label}
    </label>
  );
}
const TONES: Record<string, string> = {
  confirmed: "bg-sky-100 text-sky-900",
  checked_in: "bg-amber-100 text-amber-900",
  completed: "bg-emerald-100 text-emerald-900",
  paid: "bg-emerald-100 text-emerald-900",
  open: "bg-amber-100 text-amber-900",
  no_show: "bg-red-100 text-danger",
  refunded: "bg-red-100 text-danger",
};
export const statusLabel = (s: string) => (s.charAt(0).toUpperCase() + s.slice(1)).replace("_", " ");
export function Badge({ status }: { status: string }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[status] ?? "bg-ink/6 text-ink-soft"}`}>
      {statusLabel(status)}
    </span>
  );
}
export function Tabs({ items, active }: { items: { key: string; label: string; href: string }[]; active: string }) {
  return (
    <div className="flex max-w-full gap-0.5 overflow-x-auto rounded-xl bg-ink/6 p-1">
      {items.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === active ? "page" : undefined}
          className={`whitespace-nowrap rounded-lg px-3 py-1 text-sm transition-colors ${t.key === active ? "bg-surface font-medium text-ink shadow-sm" : "text-ink-soft hover:text-ink"}`}>
          {t.label}
        </Link>
      ))}
    </div>
  );
}
/** Ranked amounts with one bar each, all in one hue because the bars only show size. */
export function BarList({ rows, empty }: { rows: { key: string; label: string; value: number; display: string; note?: string }[]; empty: string }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-ink-soft">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="text-sm">
          <div className="flex justify-between gap-3">
            <span className="min-w-0 truncate">{r.label}{r.note && <span className="text-ink-soft"> · {r.note}</span>}</span>
            <span className="tabular-nums">{r.display}</span>
          </div>
          <div className="mt-1.5 h-1.5"><div className="h-1.5 rounded-r bg-[#257de0]" style={{ width: `${Math.max(0, (r.value / max) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
