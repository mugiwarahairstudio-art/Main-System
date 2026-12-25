import Link from "next/link";
import type { ReactNode } from "react";

export const inputCls =
  "w-full rounded-ui border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-ink focus:ring-1 focus:ring-ink disabled:bg-paper";
export const btn =
  "inline-flex items-center justify-center rounded-ui bg-ink px-3.5 py-2 text-sm font-semibold text-white hover:bg-ink/88 disabled:opacity-50";
export const btnGhost =
  "inline-flex items-center justify-center rounded-ui border border-line bg-white px-3 py-1.5 text-sm font-medium text-ink hover:bg-ink/10 disabled:opacity-50";

export function PageHeader({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-ink-soft">{sub}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
export function Card({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-lg border border-line bg-white p-5 ${className}`}>
      {title && (
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Stat({ label, value, hint }: { label: string; value: string; hint?: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4">
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="mt-1 whitespace-nowrap text-base font-semibold sm:text-2xl">{value}</p>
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
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-ink-soft">
            {cs.map((c, i) => (
              <th key={i} className={`whitespace-nowrap py-2 pr-4 font-medium last:pr-0 ${c.right ? "text-right" : ""}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line last:border-0">
              {r.cells.map((cell, i) => (
                <td key={i} className={`py-2.5 pr-4 align-middle last:pr-0 ${cs[i]?.right ? "whitespace-nowrap text-right tabular-nums" : ""}`}>{cell}</td>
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
    <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${TONES[status] ?? "bg-paper text-ink"}`}>
      {statusLabel(status)}
    </span>
  );
}
export function Tabs({ items, active }: { items: { key: string; label: string; href: string }[]; active: string }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-ui border border-line bg-white p-0.5">
      {items.map((t) => (
        <Link key={t.key} href={t.href} aria-current={t.key === active ? "page" : undefined}
          className={`rounded px-2.5 py-1 text-sm ${t.key === active ? "bg-ink text-white" : "text-ink hover:bg-ink/10"}`}>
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
          <div className="mt-1 h-2"><div className="h-2 rounded-r bg-[#257de0]" style={{ width: `${Math.max(0, (r.value / max) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
