import Link from "next/link";
import { formatIDR } from "@/lib/money";
import { ownerContext } from "@/features/admin/access";
import { deleteExpense, saveExpense } from "@/features/admin/actions";
import { revenueChart } from "@/features/admin/chart-data";
import { addDays, daysBetween, fmtDay, parseRange, today } from "@/features/admin/dates";
import { ModalForm } from "@/features/admin/modal-form";
import { expensesIn, itemBreakdown, paymentsByMethod, salesTotals } from "@/features/admin/queries";
import { RangePicker } from "@/features/admin/range-picker";
import { RevenueChart } from "@/features/admin/revenue-chart";
import { BarList, btnGhost, Card, Field, inputCls, PageHeader, Stat, Table } from "@/features/admin/ui";

const METHODS: Record<string, string> = { cash: "Cash", card: "Card", qris: "QRIS", transfer: "Bank transfer", other: "Other" };
type Expense = Awaited<ReturnType<typeof expensesIn>>[number];

export default async function Financials({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  const ctx = await ownerContext();
  const r = parseRange(await searchParams);
  const n = daysBetween(r.from, r.to);
  const prev = { from: addDays(r.from, -n), to: addDays(r.from, -1) };
  const [tot, was, chart, methods, items, spent] = await Promise.all([
    salesTotals(ctx.ids, r), salesTotals(ctx.ids, prev), revenueChart(ctx.all, ctx.ids, r),
    paymentsByMethod(ctx.ids, r), itemBreakdown(ctx.ids, r), expensesIn(ctx.ids, r),
  ]);
  const commission = items.byStaff.reduce((s, x) => s + x.commission, 0);
  const costs = spent.reduce((s, x) => s + x.amountIdr, 0);
  const unitemised = tot.net - items.byItem.reduce((s, x) => s + x.amount, 0);
  const change = was.revenue ? Math.round(((tot.revenue - was.revenue) / was.revenue) * 100) : null;
  const nameOf = (id: string) => ctx.all.find((l) => l.id === id)?.name ?? "";
  const fields = (e?: Expense) => (
    <>
      {e && <input type="hidden" name="id" value={e.id} />}
      <Field label="Location">
        <select name="locationId" required className={inputCls} defaultValue={e?.locationId ?? ctx.selected?.id ?? ctx.allowed[0]?.id}>
          {ctx.allowed.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </Field>
      <Field label="Category">
        <input name="category" required list="expense-categories" className={inputCls} defaultValue={e?.category} />
        <datalist id="expense-categories">{["Rent", "Salaries", "Supplies", "Utilities", "Marketing", "Maintenance"].map((c) => <option key={c} value={c} />)}</datalist>
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Amount (Rp)"><input name="amountIdr" required inputMode="numeric" className={inputCls} defaultValue={e?.amountIdr} /></Field>
        <Field label="Date"><input type="date" name="spentOn" required className={inputCls} defaultValue={e?.spentOn ?? today()} /></Field>
      </div>
      <Field label="Note"><input name="note" className={inputCls} defaultValue={e?.note ?? ""} /></Field>
    </>
  );
  const line = (label: string, value: number, strong = false) => (
    <div className={`flex justify-between py-2 text-sm ${strong ? "border-t border-line font-semibold" : ""}`}><dt>{label}</dt><dd className="tabular-nums">{formatIDR(value)}</dd></div>
  );
  return (
    <>
      <PageHeader title="Financials" sub={`${fmtDay(r.from, { day: "numeric", month: "long", year: "numeric" })} to ${fmtDay(r.to, { day: "numeric", month: "long", year: "numeric" })}, ${ctx.selected?.name ?? "all locations"}`}>
        <a href={`/admin/financials/export?from=${r.from}&to=${r.to}`} className={btnGhost}>Download CSV</a>
      </PageHeader>
      <RangePicker base="/admin/financials" range={r} />
      <div className="mt-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Revenue" value={formatIDR(tot.revenue)} hint={change === null ? "No sales in the period before" : `${change >= 0 ? "Up" : "Down"} ${Math.abs(change)}% on the ${n === 1 ? "day" : `${n} days`} before`} />
        <Stat label="Estimated profit" value={formatIDR(tot.net - commission - costs)} hint="After commission and expenses" />
        <Stat label="Paid sales" value={String(tot.count)} />
        <Stat label="Average sale" value={formatIDR(tot.count ? Math.round(tot.revenue / tot.count) : 0)} />
      </div>
      <Card title={`Revenue by ${chart.unit}`} className="mt-4"><RevenueChart points={chart.points} series={chart.series} /></Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Profit estimate">
          <dl>
            {line("Revenue", tot.revenue)}
            {line("Less tax collected", -tot.tax)}
            {line("Less tips", -tot.tip)}
            {line("Net sales", tot.net, true)}
            {line("Less staff commission", -commission)}
            {line("Less expenses", -costs)}
            {line("Estimated profit", tot.net - commission - costs, true)}
          </dl>
          <p className="mt-3 text-xs text-ink-soft">Discounts of {formatIDR(tot.discount)} are already taken off. Commission uses each stylist’s current percentage, on services only.</p>
        </Card>
        <Card title="Money received by method">
          <BarList empty="No payments in this period." rows={methods.map((m) => ({ key: m.method, label: METHODS[m.method] ?? m.method, value: m.amount, display: formatIDR(m.amount), note: `${m.count} ${m.count === 1 ? "payment" : "payments"}` }))} />
          <p className="mt-4 text-xs text-ink-soft">Refunds are taken off on the day they were paid out, so this can differ from revenue.</p>
        </Card>
        <Card title="Top services and products">
          <BarList empty="No itemised sales in this period." rows={[...items.byItem.slice(0, 8).map((i) => ({ key: i.key, label: i.name, value: i.amount, display: formatIDR(i.amount), note: `${i.qty} sold` })),
            ...(items.byItem.length > 8 ? [{ key: "rest", label: "Everything else", value: items.byItem.slice(8).reduce((s, i) => s + i.amount, 0), display: formatIDR(items.byItem.slice(8).reduce((s, i) => s + i.amount, 0)) }] : []),
            ...(unitemised > 0 && items.byItem.length ? [{ key: "none", label: "Sales with no item details", value: unitemised, display: formatIDR(unitemised) }] : [])]} />
        </Card>
        <Card title="Staff">
          <Table empty="No sales are linked to a stylist in this period." cols={["Name", { label: "Items", right: true }, { label: "Sales", right: true }, { label: "Commission", right: true }]}
            rows={items.byStaff.map((s) => ({ key: s.id, cells: [s.name, s.qty, formatIDR(s.amount), `${formatIDR(s.commission)} (${s.pct}%)`] }))} />
        </Card>
      </div>
      <Card title="Expenses" className="mt-4" action={<ModalForm trigger="Add expense" title="Add expense" action={saveExpense}>{fields()}</ModalForm>}>
        <Table empty="No expenses in this period. Add rent, salaries and supplies to make the profit figure useful."
          cols={["Date", "Category", "Location", "Note", { label: "Amount", right: true }, { label: "", right: true }]}
          rows={spent.map((e) => ({ key: e.id, cells: [fmtDay(e.spentOn), e.category, nameOf(e.locationId), e.note ?? "", formatIDR(e.amountIdr),
            <span key="a" className="inline-flex gap-2"><ModalForm trigger="Edit" title="Edit expense" action={saveExpense}>{fields(e)}</ModalForm>
              <ModalForm trigger="Delete" title="Delete this expense?" submit="Delete" action={deleteExpense}><input type="hidden" name="id" value={e.id} /><p className="text-sm">{e.category}, {formatIDR(e.amountIdr)}. This cannot be undone.</p></ModalForm></span>] }))} />
      </Card>
      <p className="mt-4 text-sm text-ink-soft">Looking for one receipt? Search <Link className="underline" href="/admin/sales">all sales</Link>.</p>
    </>
  );
}
