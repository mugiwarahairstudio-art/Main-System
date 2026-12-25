import Link from "next/link";
import { Suspense } from "react";
import { getPosContext } from "@/features/pos/context";
import { PANEL, posButton, SALE_STATUS } from "@/features/pos/look";
import { getSalesForDay } from "@/features/pos/queries";
import { METHOD_LABEL } from "@/features/pos/schemas";
import { formatIDR } from "@/lib/money";
import { addDays, businessDateTime, formatDate, isDateStr, todayStr } from "@/lib/time";

type Search = Promise<{ date?: string | string[] }>;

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
  const link = posButton("outline");
  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{label}</h1>
        <div className="flex gap-2">
          <Link className={link} href={`/pos/sales?date=${addDays(date, -1)}`}>Day before</Link>
          {date < todayStr() && <Link className={link} href={`/pos/sales?date=${addDays(date, 1)}`}>Day after</Link>}
        </div>
      </div>
      <div className={`${PANEL} p-5`}>
        <p className="text-sm text-ink-soft">{paid.length} paid {paid.length === 1 ? "sale" : "sales"}</p>
        <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{formatIDR(paid.reduce((s, r) => s + r.totalIdr, 0))}</p>
      </div>
      {rows.length ? (
        <div className={`${PANEL} overflow-x-auto px-2`}>
          <table className="w-full text-left">
            <thead className="border-b border-line/70 text-sm text-ink-soft">
              <tr>{["Time", "Receipt", "Client", "Paid by", "Status"].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}<th className="px-4 py-2 text-right font-medium">Total</th></tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 tabular-nums">{r.at}</td>
                  <td className="whitespace-nowrap px-4 py-3"><Link className="font-medium underline underline-offset-4" href={`/pos/receipt/${r.id}`}>{r.receiptNo}</Link></td>
                  <td className="px-4 py-3">{r.client ?? "Walk-in"}</td>
                  <td className="px-4 py-3">{r.methods.map((m) => METHOD_LABEL[m]).join(", ") || "–"}</td>
                  <td className="px-4 py-3"><span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${SALE_STATUS[r.status].className}`}>{SALE_STATUS[r.status].label}</span></td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatIDR(r.totalIdr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="py-12 text-center text-ink-soft">No sales on this day.</p>}
    </div>
  );
}
