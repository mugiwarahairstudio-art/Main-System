import Link from "next/link";
import { Plus } from "lucide-react";
import { and, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { shifts } from "@/db/schema";
import { formatIDR } from "@/lib/money";
import { adminContext } from "@/features/admin/access";
import { revenueChart } from "@/features/admin/chart-data";
import { addDays, fmtDateTime, fmtDay, fmtTime, monthStart, today } from "@/features/admin/dates";
import { bookingsBetween, salesTotals } from "@/features/admin/queries";
import { RevenueChart } from "@/features/admin/revenue-chart";
import { Badge, btn, Card, PageHeader, Stat, Stats, Table } from "@/features/admin/ui";

export default async function Overview() {
  const ctx = await adminContext();
  const t = today();
  const lastWeek = addDays(t, -7);
  const [now, before, month, chart, day, open] = await Promise.all([
    salesTotals(ctx.ids, { from: t, to: t }),
    salesTotals(ctx.ids, { from: lastWeek, to: lastWeek }),
    salesTotals(ctx.ids, { from: monthStart(t), to: t }),
    revenueChart(ctx.all, ctx.ids, { from: addDays(t, -13), to: t }),
    bookingsBetween(ctx.ids, t, t),
    db.select().from(shifts).where(and(inArray(shifts.locationId, ctx.ids), isNull(shifts.closedAt))),
  ]);
  const live = day.filter((b) => b.status !== "cancelled" && b.status !== "no_show");
  const nameOf = (id: string) => ctx.all.find((l) => l.id === id)?.name ?? "";
  return (
    <>
      <PageHeader title="Overview" sub={`${fmtDay(t, { weekday: "long", day: "numeric", month: "long" })}, ${ctx.selected?.name ?? "all locations"}`}>
        <Link href="/admin/bookings/new" className={btn}><Plus className="size-4" aria-hidden />New booking</Link>
      </PageHeader>
      <Stats>
        <Stat label="Revenue today" value={formatIDR(now.revenue)} hint={`${formatIDR(before.revenue)} on this day last week`} />
        <Stat label="Paid sales today" value={String(now.count)} hint={now.count ? `${formatIDR(Math.round(now.revenue / now.count))} on average` : "None yet"} />
        <Stat label="Bookings today" value={String(live.length)} hint={`${live.filter((b) => b.status === "confirmed").length} still to arrive`} />
        <Stat label="Revenue this month" value={formatIDR(month.revenue)} hint={`${month.count} paid sales`} />
      </Stats>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Revenue, last 14 days" className="xl:col-span-2"><RevenueChart points={chart.points} series={chart.series} /></Card>
        <Card title="Open shifts" action={<Link href="/admin/shifts" className="text-sm underline">All shifts</Link>}>
          {open.length ? (
            <ul className="space-y-3 text-sm">
              {open.map((s) => <li key={s.id}><p className="font-medium">{nameOf(s.locationId)}</p><p className="text-ink-soft">Since {fmtDateTime(s.openedAt)}, float {formatIDR(s.openingCashIdr)}</p></li>)}
            </ul>
          ) : <p className="text-sm text-ink-soft">No register is open. Staff open a shift from the POS.</p>}
        </Card>
      </div>
      <Card title="Today’s bookings" className="mt-4" action={<Link href="/admin/bookings" className="text-sm underline">Open calendar</Link>}>
        <Table empty="No bookings today." cols={["Time", "Client", "Services", "Stylist", ...(ctx.ids.length > 1 ? ["Location"] : []), "Status"]}
          rows={day.map((b) => ({ key: b.id, cells: [
            <Link key="t" className="font-medium underline" href={`/admin/bookings?date=${t}&booking=${b.id}`}>{fmtTime(b.startsAt)}</Link>,
            b.customer?.name ?? "Walk-in", b.services.map((s) => s.name).join(", ") || "–", b.staffName,
            ...(ctx.ids.length > 1 ? [nameOf(b.locationId)] : []), <Badge key="s" status={b.status} />,
          ] }))} />
      </Card>
    </>
  );
}
