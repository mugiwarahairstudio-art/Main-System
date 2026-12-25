import { Suspense } from "react";
import { CloseDrawer, OpenDrawer } from "@/features/pos/components/drawer";
import { getPosContext } from "@/features/pos/context";
import { PANEL } from "@/features/pos/look";
import { getShiftReport } from "@/features/pos/queries";
import { METHOD_LABEL } from "@/features/pos/schemas";
import { differenceText } from "@/features/pos/calc";
import { formatIDR } from "@/lib/money";

export default function DrawerPage() {
  return <Suspense fallback={<p className="p-6 text-ink-soft">Loading…</p>}><Content /></Suspense>;
}

async function Content() {
  const { location } = await getPosContext();
  if (!location) return null;
  const { shift, closed } = await getShiftReport(location.id);
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 lg:p-8">
      <h1 className="text-2xl font-semibold tracking-tight">Cash drawer</h1>
      {shift ? (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={`${PANEL} p-5 lg:p-6`}>
            <h2 className="mb-4 text-[15px] font-semibold">Since {shift.opened}{shift.openedBy ? `, opened by ${shift.openedBy}` : ""}</h2>
            <dl className="space-y-2 tabular-nums">
              <Line label="Paid sales" value={String(shift.salesCount)} />
              {shift.methods.map((m) => <Line key={m.method} label={METHOD_LABEL[m.method]} value={formatIDR(m.totalIdr)} />)}
              <Line label="Tips included" value={formatIDR(shift.tipsIdr)} />
            </dl>
          </section>
          <section className={`${PANEL} p-5 lg:p-6`}>
            <h2 className="mb-4 text-[15px] font-semibold">Close the drawer</h2>
            <dl className="mb-4 space-y-2 tabular-nums">
              <Line label="Cash at opening" value={formatIDR(shift.openingCashIdr)} />
              <Line label="Cash taken, less refunds" value={formatIDR(shift.cashIdr)} />
              <Line label="Should be in the drawer" value={formatIDR(shift.expectedCashIdr)} strong />
            </dl>
            <CloseDrawer expectedCashIdr={shift.expectedCashIdr} />
          </section>
        </div>
      ) : (
        <section className={`${PANEL} p-5 lg:p-6`}><OpenDrawer /></section>
      )}
      {closed.length > 0 && (
        <section>
          <h2 className="mb-3 text-[15px] font-semibold">Last closings</h2>
          <div className={`${PANEL} overflow-x-auto px-2`}>
            <table className="w-full text-left">
              <thead className="border-b border-line/70 text-sm text-ink-soft"><tr>{["Closed", "Expected", "Counted", "Result"].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line/70 tabular-nums">
                {closed.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">{c.closed}</td><td className="px-4 py-3">{formatIDR(c.expectedCashIdr)}</td>
                    <td className="px-4 py-3">{formatIDR(c.countedCashIdr)}</td><td className="px-4 py-3">{differenceText(c.countedCashIdr, c.expectedCashIdr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div className={`flex justify-between gap-4 ${strong ? "text-lg font-semibold" : ""}`}><dt>{label}</dt><dd>{value}</dd></div>;
}
