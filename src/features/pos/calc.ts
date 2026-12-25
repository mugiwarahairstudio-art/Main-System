import { formatIDR } from "@/lib/money";

/** Pure money maths, shared by the screen and the server. Every amount is a whole rupiah integer. */

export type Discount = { type: "amount" | "percent"; value: number };
export type Totals = {
  subtotalIdr: number;
  discountIdr: number;
  taxIdr: number;
  tipIdr: number;
  totalIdr: number;
};

/** The largest amount a check may reach: Postgres integers stop at 2,147,483,647. */
export const MAX_IDR = 2_000_000_000;

export function computeTotals(input: {
  lines: { unitPriceIdr: number; qty: number }[];
  discount: Discount;
  taxPct: number;
  tipIdr: number;
}): Totals {
  const subtotalIdr = input.lines.reduce((sum, l) => sum + l.unitPriceIdr * l.qty, 0);
  const wanted =
    input.discount.type === "percent"
      ? Math.round((subtotalIdr * input.discount.value) / 100)
      : Math.round(input.discount.value);
  const discountIdr = Math.min(Math.max(wanted, 0), subtotalIdr);
  const taxIdr = Math.round(((subtotalIdr - discountIdr) * input.taxPct) / 100);
  const tipIdr = Math.max(0, Math.round(input.tipIdr));
  return { subtotalIdr, discountIdr, taxIdr, tipIdr, totalIdr: subtotalIdr - discountIdr + taxIdr + tipIdr };
}

/** Quick-cash buttons: the exact total plus the next sensible banknote amounts. */
export function cashSuggestions(dueIdr: number): number[] {
  if (dueIdr <= 0) return [];
  const steps = [10_000, 20_000, 50_000, 100_000].map((n) => Math.ceil(dueIdr / n) * n);
  return [...new Set([dueIdr, ...steps])].sort((a, b) => a - b).slice(0, 4);
}

const TENDERED = /^Cash received (\d+)$/;

/** The cash handed over is kept in the payment reference so a reprint can show the change. */
export function tenderedReference(tenderedIdr: number): string {
  return `Cash received ${tenderedIdr}`;
}

export function parseTendered(reference: string | null): number | null {
  const m = reference?.match(TENDERED);
  return m ? Number(m[1]) : null;
}

export function differenceText(countedIdr: number, expectedIdr: number) {
  const d = countedIdr - expectedIdr;
  return d === 0 ? "Matches" : `${formatIDR(Math.abs(d))} ${d > 0 ? "over" : "short"}`;
}
