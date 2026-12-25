import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { formatIDR } from "@/lib/money";
import { adminContext } from "@/features/admin/access";
import { moveBooking, setBookingStatus } from "@/features/admin/actions";
import { addDays, dayKey, fmtDay, fmtTime, isDayKey, minuteOfDay, today, weekStart } from "@/features/admin/dates";
import { InlineForm } from "@/features/admin/modal-form";
import { activeStaff, bookingsBetween, type BookingRow } from "@/features/admin/queries";
import { Badge, btn, btnGhost, Card, Field, inputCls, PageHeader, statusLabel, Table, Tabs } from "@/features/admin/ui";

const BLOCK: Record<string, string> = {
  confirmed: "border-sky-600 bg-sky-50", checked_in: "border-amber-500 bg-amber-50", completed: "border-emerald-600 bg-emerald-50",
};
const PX_PER_MIN = 1.2;
const NEXT: Record<string, [string, string][]> = {
  confirmed: [["checked_in", "Check in"], ["no_show", "No-show"], ["cancelled", "Cancel booking"]],
  checked_in: [["completed", "Complete"], ["confirmed", "Undo check-in"], ["cancelled", "Cancel booking"]],
  completed: [["checked_in", "Reopen"]],
  cancelled: [["confirmed", "Restore"]],
  no_show: [["confirmed", "Restore"]],
};

export default async function Bookings({ searchParams }: { searchParams: Promise<{ date?: string; view?: string; booking?: string }> }) {
  const ctx = await adminContext();
  const sp = await searchParams;
  const date = isDayKey(sp.date) ? sp.date : today();
  const view = sp.view === "week" || sp.view === "list" ? sp.view : "day";
  const from = view === "day" ? date : weekStart(date);
  const to = view === "day" ? date : addDays(from, 6);
  const [rows, team] = await Promise.all([bookingsBetween(ctx.ids, from, to), activeStaff(ctx.ids)]);
  const href = (o: { date?: string; view?: string; booking?: string }) => `/admin/bookings?${new URLSearchParams({ date, view, ...o })}`;
  const open = rows.find((b) => b.id === sp.booking);
  const jump = view === "day" ? 1 : 7;
  const nameOf = (id: string) => ctx.all.find((l) => l.id === id)?.name ?? "";
  const many = ctx.ids.length > 1;
  return (
    <>
      <PageHeader title="Bookings" sub={`${view === "day" ? fmtDay(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : `${fmtDay(from)} to ${fmtDay(to)}`}, ${ctx.selected?.name ?? "all locations"}`}>
        <Link href={`/admin/bookings/new?date=${date}`} className={btn}><Plus className="size-4" aria-hidden />New booking</Link>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tabs active={view} items={[["day", "Day"], ["week", "Week"], ["list", "List"]].map(([key, label]) => ({ key, label, href: href({ view: key }) }))} />
        <Link className={btnGhost} aria-label="Previous" href={href({ date: addDays(date, -jump) })}><ChevronLeft className="size-4" aria-hidden /></Link>
        <Link className={btnGhost} href={href({ date: today() })}>Today</Link>
        <Link className={btnGhost} aria-label="Next" href={href({ date: addDays(date, jump) })}><ChevronRight className="size-4" aria-hidden /></Link>
        <form className="flex gap-2"><input type="hidden" name="view" value={view} /><input key={date} type="date" name="date" aria-label="Go to date" defaultValue={date} className={inputCls} /><button className={btnGhost}>Go</button></form>
      </div>
      {open && (
        <Card className="mb-4" title={open.customer?.name ?? "Walk-in"} action={<Link className="text-sm underline" href={href({})}>Close</Link>}>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-2 text-sm">
              <p><Badge status={open.status} /></p>
              <p>{fmtDay(dayKey(open.startsAt))}, {fmtTime(open.startsAt)} to {fmtTime(open.endsAt)} with {open.staffName}, {nameOf(open.locationId)}</p>
              <ul>{open.services.map((s, i) => <li key={i}>{s.name}, {formatIDR(s.priceIdr)}</li>)}</ul>
              <p>{open.customer?.phone && <a className="underline" href={`tel:${open.customer.phone}`}>{open.customer.phone}</a>} {open.customer?.email && <a className="underline" href={`mailto:${open.customer.email}`}>{open.customer.email}</a>}</p>
              <p className="text-ink-soft">Booked from: {statusLabel(open.source)}</p>
              <InlineForm key={open.status} action={setBookingStatus} className="flex flex-wrap items-center gap-2 pt-2">
                <input type="hidden" name="id" value={open.id} />
                {NEXT[open.status].map(([s, label], i) => <button key={s} name="status" value={s} className={i === 0 ? btn : btnGhost}>{label}</button>)}
              </InlineForm>
              {(open.status === "confirmed" || open.status === "checked_in") && <Link className={btnGhost} href="/pos">Take payment in POS</Link>}
            </div>
            <InlineForm key={open.id} action={moveBooking} className="space-y-3">
              <input type="hidden" name="id" value={open.id} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date"><input type="date" name="date" required className={inputCls} defaultValue={dayKey(open.startsAt)} /></Field>
                <Field label="Start"><input type="time" name="time" required className={inputCls} defaultValue={fmtTime(open.startsAt)} /></Field>
              </div>
              <Field label="Stylist"><select name="staffId" className={inputCls} defaultValue={open.staffId ?? undefined}>{team.filter((s) => s.locationId === open.locationId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
              <Field label="Notes"><textarea name="notes" rows={2} className={inputCls} defaultValue={open.notes ?? ""} /></Field>
              <button className={btnGhost}>Save changes</button>
            </InlineForm>
          </div>
        </Card>
      )}
      {view === "day" && <DayGrid rows={rows} team={ctx.ids.flatMap((id) => team.filter((s) => s.locationId === id))} href={(id) => href({ booking: id })} selected={open?.id} locationName={many ? nameOf : undefined} />}
      {view === "week" && (
        <div className="grid gap-2 md:grid-cols-4 xl:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
            const own = rows.filter((b) => dayKey(b.startsAt) === d);
            return (
              <section key={d} className={`min-w-0 rounded-xl border bg-surface p-3 ${d === today() ? "border-ink" : "border-line"}`}>
                <h2 className="mb-2 text-sm font-semibold"><Link href={href({ date: d, view: "day" })}>{fmtDay(d)}</Link></h2>
                {own.length === 0 && <p className="text-xs text-ink-soft">No bookings</p>}
                <ul className="space-y-1">{own.map((b) => <li key={b.id}><Link href={href({ booking: b.id })} className={`block rounded border-l-4 px-2 py-1 text-xs ${BLOCK[b.status] ?? "border-line bg-paper text-ink-soft line-through"}`}><span className="font-medium">{fmtTime(b.startsAt)}</span> {b.customer?.name ?? "Walk-in"}<span className="block truncate text-ink-soft">{b.staffName}</span></Link></li>)}</ul>
              </section>
            );
          })}
        </div>
      )}
      {view === "list" && (
        <Card><Table empty="No bookings this week." cols={["When", "Client", "Services", "Stylist", ...(many ? ["Location"] : []), "Status", { label: "Value", right: true }]}
          rows={rows.map((b) => ({ key: b.id, cells: [<Link key="w" className="underline" href={href({ booking: b.id })}>{fmtDay(dayKey(b.startsAt))}, {fmtTime(b.startsAt)}</Link>, b.customer?.name ?? "Walk-in", b.services.map((s) => s.name).join(", "), b.staffName, ...(many ? [nameOf(b.locationId)] : []), <Badge key="s" status={b.status} />, formatIDR(b.priceIdr)] }))} /></Card>
      )}
    </>
  );
}

function DayGrid({ rows, team, href, selected, locationName }: { rows: BookingRow[]; team: { id: string; name: string; locationId: string }[]; href: (id: string) => string; selected?: string; locationName?: (id: string) => string }) {
  const shown = rows.filter((b) => b.status !== "cancelled" && b.status !== "no_show");
  const off = rows.filter((b) => b.status === "cancelled" || b.status === "no_show");
  const cols = team.map((s) => ({ id: s.id, name: s.name, place: locationName?.(s.locationId) }));
  // Someone who has left can still have bookings on this day.
  for (const b of shown) if (!cols.some((c) => c.id === (b.staffId ?? ""))) cols.push({ id: b.staffId ?? "", name: b.staffName, place: locationName?.(b.locationId) });
  if (!cols.length) return <Card><p className="text-sm text-ink-soft">Add staff first, then their day appears here.</p></Card>;
  const endOf = (b: BookingRow) => minuteOfDay(b.startsAt) + (b.endsAt.getTime() - b.startsAt.getTime()) / 60000;
  const first = Math.floor(Math.min(9 * 60, ...shown.map((b) => minuteOfDay(b.startsAt))) / 60);
  const last = Math.ceil(Math.max(20 * 60, ...shown.map(endOf)) / 60);
  const hours = Array.from({ length: last - first }, (_, i) => first + i);
  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <div className="flex min-w-max">
          <div className="sticky left-0 z-10 w-14 shrink-0 bg-white pt-12">
            {hours.map((h) => <div key={h} className="pr-2 text-right text-xs text-ink-soft" style={{ height: 60 * PX_PER_MIN }}>{String(h % 24).padStart(2, "0")}:00</div>)}
          </div>
          {cols.map((c) => (
            <div key={c.id} className="min-w-40 flex-1 border-l border-line">
              <div className="flex h-12 flex-col justify-center px-2 text-sm font-medium"><span className="truncate">{c.name}</span>{c.place && <span className="truncate text-xs font-normal text-ink-soft">{c.place}</span>}</div>
              <div className="relative">
                {hours.map((h) => <div key={h} className="border-t border-line" style={{ height: 60 * PX_PER_MIN }} />)}
                {shown.filter((b) => (b.staffId ?? "") === c.id).map((b) => (
                  <Link key={b.id} href={href(b.id)} style={{ top: (minuteOfDay(b.startsAt) - first * 60) * PX_PER_MIN + 1, height: Math.max(24, (endOf(b) - minuteOfDay(b.startsAt)) * PX_PER_MIN - 2) }}
                    className={`absolute inset-x-1 overflow-hidden rounded-lg border-l-[3px] px-2 py-1 text-xs hover:brightness-95 ${BLOCK[b.status]} ${selected === b.id ? "ring-2 ring-ink" : ""}`}>
                    <span className="font-semibold">{fmtTime(b.startsAt)} {b.customer?.name ?? "Walk-in"}</span>
                    <span className="block truncate text-ink">{b.services.map((s) => s.name).join(", ")}</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      {off.length > 0 && <p className="mt-3 text-sm text-ink-soft">Not shown on the grid: {off.map((b, i) => <span key={b.id}>{i > 0 && ", "}<Link className="underline" href={href(b.id)}>{fmtTime(b.startsAt)} {b.customer?.name ?? "Walk-in"}</Link> ({statusLabel(b.status).toLowerCase()})</span>)}</p>}
    </>
  );
}
