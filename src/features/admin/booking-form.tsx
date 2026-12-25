"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatIDR } from "@/lib/money";
import { formatDuration } from "@/lib/time";
import { addBooking, loadSlots, type SlotOption } from "./actions";
import { FormMessage, useFormAction } from "./modal-form";
import { btn, Card, Field, inputCls } from "./ui";

type Props = {
  locations: { id: string; name: string }[];
  services: { id: string; name: string; category: string; durationMin: number; priceIdr: number }[];
  staff: { id: string; name: string; locationId: string }[];
  initial: { locationId: string; date: string };
};

export function BookingForm({ locations, services, staff, initial }: Props) {
  const router = useRouter();
  const [locationId, setLocation] = useState(initial.locationId);
  const [date, setDate] = useState(initial.date);
  const [staffId, setStaff] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [time, setTime] = useState("");
  const [found, setFound] = useState<{ key: string; slots: SlotOption[]; failed?: boolean }>({ key: "", slots: [] });
  const { state, pending, onSubmit } = useFormAction(addBooking, () => router.push(`/admin/bookings?date=${date}`));

  const query = picked.length && locationId && date ? JSON.stringify({ locationId, date, staffId, serviceIds: picked }) : "";
  useEffect(() => {
    if (!query) return;
    let live = true;
    loadSlots(JSON.parse(query)).then(
      (slots) => live && setFound({ key: query, slots }),
      () => live && setFound({ key: query, slots: [], failed: true }),
    );
    return () => { live = false; };
  }, [query]);
  const ready = found.key === query;
  const chosen = services.filter((s) => picked.includes(s.id));

  return (
    <form onSubmit={onSubmit} className="grid items-start gap-4 lg:grid-cols-2">
      <Card title="Services">
        <div className="space-y-2">
          {services.map((s) => (
            <label key={s.id} className="flex items-center gap-3 text-sm">
              <input type="checkbox" name="serviceIds" value={s.id} checked={picked.includes(s.id)} className="size-4 accent-ink"
                onChange={(e) => setPicked((p) => (e.target.checked ? [...p, s.id] : p.filter((x) => x !== s.id)))} />
              <span className="flex-1">{s.name} <span className="text-ink-soft">{formatDuration(s.durationMin)}</span></span>
              <span className="tabular-nums">{formatIDR(s.priceIdr)}</span>
            </label>
          ))}
          {!services.length && <p className="text-sm text-ink-soft">Add services first.</p>}
        </div>
        {chosen.length > 0 && <p className="mt-4 border-t border-line pt-3 text-sm font-semibold">{formatDuration(chosen.reduce((n, s) => n + s.durationMin, 0))}, {formatIDR(chosen.reduce((n, s) => n + s.priceIdr, 0))}</p>}
      </Card>
      <div className="space-y-4">
        <Card title="Time">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Location"><select name="locationId" value={locationId} onChange={(e) => { setLocation(e.target.value); setStaff(""); }} className={inputCls}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
            <Field label="Stylist"><select name="staffId" value={staffId} onChange={(e) => setStaff(e.target.value)} className={inputCls}><option value="">Anyone free</option>{staff.filter((s) => s.locationId === locationId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="Date"><input type="date" name="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
            <Field label="Start" hint="Pick a free time or type one."><input type="time" name="time" required value={time} onChange={(e) => setTime(e.target.value)} className={inputCls} /></Field>
          </div>
          <div className="mt-4 text-sm" aria-live="polite">
            {!query && <p className="text-ink-soft">Choose a service to see free times.</p>}
            {query && !ready && <p className="text-ink-soft">Checking free times…</p>}
            {query && ready && found.failed && <p className="text-danger">Free times could not be loaded. You can still type a time.</p>}
            {query && ready && !found.failed && !found.slots.length && <p className="text-ink-soft">No free times in opening hours on this day.</p>}
            {query && ready && <div className="flex flex-wrap gap-2">{found.slots.map((s) => <button type="button" key={s.startsAt} aria-pressed={time === s.time} onClick={() => setTime(s.time)} className={`rounded-ui border px-3 py-1.5 tabular-nums ${time === s.time ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}>{s.time}</button>)}</div>}
          </div>
        </Card>
        <Card title="Client">
          <div className="space-y-4">
            <Field label="Name"><input name="name" required className={inputCls} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Phone or WhatsApp"><input name="phone" type="tel" className={inputCls} /></Field>
              <Field label="Email"><input name="email" type="email" className={inputCls} /></Field>
            </div>
            <Field label="Notes"><textarea name="notes" rows={2} className={inputCls} /></Field>
            <FormMessage state={state} />
            <button className={btn} disabled={pending}>{pending ? "Saving…" : "Add booking"}</button>
          </div>
        </Card>
      </div>
    </form>
  );
}
