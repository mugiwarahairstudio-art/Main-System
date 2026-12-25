import { and, asc, eq, gte, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import { customers, payments, sales } from "@/db/schema";
import { ownerContext } from "@/features/admin/access";
import { addDays, dayKey, dayStart, fmtTime, parseRange } from "@/features/admin/dates";

/** Quotes a cell, and stops a spreadsheet from running text that starts like a formula. */
function cell(v: string | number | null) {
  if (typeof v === "number") return String(v);
  const s = v ?? "";
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
}

/** Every paid or refunded sale in the range, one row each, for the bookkeeper. */
export async function GET(req: Request) {
  const ctx = await ownerContext();
  const r = parseRange(Object.fromEntries(new URL(req.url).searchParams));
  const rows = await db.select({ sale: sales, customer: customers.name }).from(sales).leftJoin(customers, eq(customers.id, sales.customerId))
    .where(and(inArray(sales.locationId, ctx.ids), inArray(sales.status, ["paid", "refunded"]), gte(sales.paidAt, dayStart(r.from)), lt(sales.paidAt, dayStart(addDays(r.to, 1)))))
    .orderBy(asc(sales.paidAt));
  const methods = new Map<string, Set<string>>();
  for (let i = 0; i < rows.length; i += 1000) {
    const part = await db.select({ saleId: payments.saleId, method: payments.method }).from(payments).where(inArray(payments.saleId, rows.slice(i, i + 1000).map((x) => x.sale.id)));
    for (const p of part) methods.set(p.saleId, (methods.get(p.saleId) ?? new Set()).add(p.method));
  }
  const head = ["Date", "Time", "Receipt", "Location", "Status", "Customer", "Subtotal", "Discount", "Tax", "Tip", "Total", "Paid by"];
  const lines = rows.map(({ sale: s, customer }) =>
    [dayKey(s.paidAt!), fmtTime(s.paidAt!), s.receiptNo, ctx.all.find((l) => l.id === s.locationId)?.name ?? "", s.status, customer,
      s.subtotalIdr, s.discountIdr, s.taxIdr, s.tipIdr, s.totalIdr, [...(methods.get(s.id) ?? [])].join(" + ")].map(cell).join(","));
  return new Response(`\uFEFF${[head.map(cell).join(","), ...lines].join("\r\n")}\r\n`, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="mugiwara-sales-${r.from}-to-${r.to}.csv"`, "cache-control": "no-store" },
  });
}
