import { buttonClass } from "@/components/ui";
import Link from "next/link";
import { Suspense } from "react";
import { getPosContext } from "@/features/pos/context";
import { getSalesForDay } from "@/features/pos/queries";
import { METHOD_LABEL } from "@/features/pos/schemas";
import { formatIDR } from "@/lib/money";
import { addDays, businessDateTime, formatDate, isDateStr, todayStr } from "@/lib/time";

type Search = Promise<{ date?: string | string[] }>;
const STATUS = { open: "Unpaid", paid: "Paid", void: "Cancelled", refunded: "Refunded" };

export default function SalesPage({ searchParams }: { searchParams: Search }) {
  return <Suspense fallback={<p className="p-6 text-ink-soft">Loading…</p>}><Content searchParams={searchParams} /></Suspense>;
}

async function Content({ searchParams }: { searchParams: Search }) {
  const { location } = await getPosContext();
  if (!location) return null;
  const raw = (await searchParams).date;
  const date = typeof raw === "string" && isDateStr(raw) ? raw : todayStr();
  const rows = await getSalesForDay(location.id, date);
  const paid = rows.filter((r) => r.status === "paid");
  const label = formatDate(businessDateTime(date));
  const link = buttonClass("outline");
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{label}</h1>
        <div className="flex gap-2">
          <Link className={link} href={`/pos/sales?date=${addDays(date, -1)}`}>Day before</Link>
          {date < todayStr() && <Link className={link} href={`/pos/sales?date=${addDays(date, 1)}`}>Day after</Link>}
        </div>
      </div>
      <p className="text-lg">{paid.length} paid {paid.length === 1 ? "sale" : "sales"}, <strong className="tabular-nums">{formatIDR(paid.reduce((s, r) => s + r.totalIdr, 0))}</strong></p>
      {rows.length ? (
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full text-left">
            <thead className="border-b border-line text-sm text-ink-soft">
              <tr>{["Time", "Receipt", "Client", "Paid by", "Status"].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}<th className="px-4 py-2 text-right font-medium">Total</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 tabular-nums">{r.at}</td>
                  <td className="whitespace-nowrap px-4 py-3"><Link className="font-medium underline underline-offset-4" href={`/pos/receipt/${r.id}`}>{r.receiptNo}</Link></td>
                  <td className="px-4 py-3">{r.client ?? "Walk-in"}</td>
                  <td className="px-4 py-3">{r.methods.map((m) => METHOD_LABEL[m]).join(", ") || "–"}</td>
                  <td className="px-4 py-3">{STATUS[r.status]}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatIDR(r.totalIdr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="py-8 text-ink-soft">No sales on this day.</p>}
    </div>
  );
}
