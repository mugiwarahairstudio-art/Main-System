"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { Button, Field, Input, Notice, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatIDR } from "@/lib/money";
import { addDays, businessDateTime, BUSINESS_TZ, firstOfMonth, formatDuration, formatLongDate, lastOfMonth } from "@/lib/time";
import { bookOnline, type BookOnlineError } from "./actions";
import { MonthCalendar, TimeList, type Day, type Slot } from "./calendar";

type Studio = { id: string; slug: string; name: string; address: string | null };
type Service = { id: string; name: string; description: string | null; category: string; durationMin: number; priceIdr: number };
type Member = { id: string; name: string; locationId: string };

const MAX_SERVICES = 8;

/** "Thu 04:00" on the visitor's own clock, or null when they are already on Bali time. */
function ownClock(startsAt: string): string | null {
  const at = new Date(startsAt);
  const show = (timeZone?: string) =>
    new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(at);
  return show() === show(BUSINESS_TZ) ? null : show();
}

export function BookingFlow(props: {
  locations: Studio[];
  services: Service[];
  team: Member[];
  today: string;
  lastDay: string;
  initialLocationId: string | null;
  initialServiceId: string | null;
}) {
  const { locations, services, team, today, lastDay } = props;
  const [locationId, setLocationId] = useState(props.initialLocationId ?? (locations.length === 1 ? locations[0].id : null));
  const [serviceIds, setServiceIds] = useState<string[]>(props.initialServiceId ? [props.initialServiceId] : []);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [month, setMonth] = useState(firstOfMonth(today));
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; days: Day[]; failed?: boolean } | null>(null);
  const [error, setError] = useState<BookOnlineError | null>(null);
  const [pending, startTransition] = useTransition();
  const detailsRef = useRef<HTMLElement>(null);

  const studio = locations.find((l) => l.id === locationId);
  const chosen = services.filter((s) => serviceIds.includes(s.id));
  const members = team.filter((m) => m.locationId === locationId);
  const total = chosen.reduce((sum, s) => sum + s.priceIdr, 0);
  const minutes = chosen.reduce((sum, s) => sum + s.durationMin, 0);

  const query =
    locationId && serviceIds.length
      ? new URLSearchParams({
          location: locationId,
          services: serviceIds.join(","),
          ...(staffId && { staff: staffId }),
          from: month < today ? today : month,
          to: lastOfMonth(month),
        }).toString()
      : null;
  const key = query && `${query}#${reload}`;

  useEffect(() => {
    if (!query || !key) return;
    const abort = new AbortController();
    fetch(`/api/availability?${query}`, { signal: abort.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(({ days }: { days: Day[] }) => {
        // Late in a month there may be nothing left: move on to the next one.
        const next = addDays(lastOfMonth(month), 1);
        if (month === firstOfMonth(today) && next <= lastDay && !days.some((d) => d.slots.length)) setMonth(next);
        setLoaded({ key, days });
      })
      .catch(() => {
        if (!abort.signal.aborted) setLoaded({ key, days: [], failed: true });
      });
    return () => abort.abort();
  }, [query, key, month, today, lastDay]);

  const current = loaded?.key === key ? loaded : null;
  const days = current?.days ?? [];
  const day = days.find((d) => d.date === pickedDate && d.slots.length) ?? days.find((d) => d.slots.length);

  /** Any change that affects open times drops the chosen one. */
  const change = (apply: () => void) => {
    apply();
    setSlot(null);
    setError(null);
  };
  const toggleService = (id: string) =>
    change(() =>
      setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length < MAX_SERVICES ? [...ids, id] : ids)),
    );
  const pickSlot = (s: Slot) => {
    setSlot(s);
    setError(null);
    requestAnimationFrame(() => detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const submit = (form: FormData) => {
    if (!locationId || !slot) return;
    const text = (name: string) => String(form.get(name) ?? "");
    startTransition(async () => {
      const problem = await bookOnline({
        locationId,
        serviceIds,
        staffId,
        startsAt: slot.startsAt,
        name: text("name"),
        phone: text("phone"),
        email: text("email"),
        notes: text("notes"),
        website: text("website"),
      });
      // Success redirects, so a value here is always a problem.
      setError(problem ?? null);
      if (problem?.slotGone) {
        setSlot(null);
        setReload((n) => n + 1);
      }
    });
  };

  const fieldError = (name: string) => (error?.field === name ? error.message : undefined);
  const own = slot && ownClock(slot.startsAt);
  const categories = [...new Set(services.map((s) => s.category))];

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[1fr_20rem] lg:gap-14">
      <div className="space-y-14">
        <Step n={1} title="Studio">
          <div className="grid gap-3 sm:grid-cols-2">
            {locations.map((l) => (
              <Choice
                key={l.id}
                type="radio"
                name="studio"
                checked={l.id === locationId}
                onChange={() =>
                  change(() => {
                    setLocationId(l.id);
                    setStaffId(null);
                  })
                }
              >
                <span className="block text-lg font-bold">{l.name}</span>
                <span className="block text-sm text-ink-soft">{l.address ?? "Address coming soon"}</span>
              </Choice>
            ))}
          </div>
        </Step>

        <Step n={2} title="Services" hint="Choose one or more. They run back to back.">
          <div className="space-y-6">
            {categories.map((category) => (
              <fieldset key={category}>
                <legend className="mb-2 text-sm font-semibold text-ink-soft">{category}</legend>
                <div className="grid gap-2">
                  {services
                    .filter((s) => s.category === category)
                    .map((s) => (
                      <Choice key={s.id} type="checkbox" checked={serviceIds.includes(s.id)} onChange={() => toggleService(s.id)}>
                        <span className="flex items-baseline justify-between gap-4">
                          <span className="font-semibold">{s.name}</span>
                          <span className="shrink-0 font-semibold tabular-nums">{formatIDR(s.priceIdr)}</span>
                        </span>
                        <span className="block text-sm text-ink-soft">
                          {[formatDuration(s.durationMin), s.description].filter(Boolean).join(". ")}
                        </span>
                      </Choice>
                    ))}
                </div>
              </fieldset>
            ))}
          </div>
        </Step>

        <Step n={3} title="Date and time" hint="Shown in Ubud time (UTC+8).">
          {!query ? (
            <p className="rounded-xl border border-dashed border-ink/25 px-6 py-8 text-ink-soft">
              Choose {!locationId && !serviceIds.length ? "a studio and a service" : !locationId ? "a studio" : "a service"} to see open times.
            </p>
          ) : (
            <>
              {members.length > 1 && (
                <fieldset className="mb-6">
                  <legend className="mb-2 text-sm font-semibold">With</legend>
                  <div className="flex flex-wrap gap-2">
                    {[{ id: null, name: "Anyone" }, ...members].map((m) => (
                      <label
                        key={m.id ?? "any"}
                        className="flex min-h-11 cursor-pointer items-center rounded-full bg-surface px-4 font-medium ring-1 ring-line hover:ring-ink has-checked:bg-ink has-checked:text-white has-checked:ring-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-straw-deep"
                      >
                        <input
                          type="radio"
                          name="stylist"
                          className="sr-only"
                          checked={staffId === m.id}
                          onChange={() => change(() => setStaffId(m.id))}
                        />
                        {m.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {error?.slotGone && (
                <Notice tone="danger" className="mb-4">
                  {error.message}
                </Notice>
              )}
              <div className="grid gap-8 xl:grid-cols-[1.2fr_1fr]">
                <MonthCalendar
                  month={month}
                  today={today}
                  lastDay={lastDay}
                  days={days}
                  loading={!current}
                  selected={day?.date ?? null}
                  onMonth={(m) => change(() => setMonth(m))}
                  onSelect={(d) => change(() => setPickedDate(d))}
                />
                <div aria-live="polite" className="min-h-40">
                  {!current ? (
                    <p className="text-ink-soft">Looking for open times…</p>
                  ) : current.failed ? (
                    <div className="space-y-3">
                      <Notice tone="danger">Open times did not load. Check your connection.</Notice>
                      <Button variant="outline" onClick={() => setReload((n) => n + 1)}>
                        Try again
                      </Button>
                    </div>
                  ) : day ? (
                    <>
                      <p className="mb-4 text-lg font-bold">{formatLongDate(businessDateTime(day.date))}</p>
                      <TimeList slots={day.slots} selected={slot?.startsAt ?? null} onSelect={pickSlot} />
                    </>
                  ) : (
                    <p className="text-ink-soft">
                      No open times this month. Try the next month{staffId ? ", or choose Anyone" : ""}.
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </Step>

        {slot && (
          <Step n={4} title="Your details" ref={detailsRef}>
            <form action={submit} onReset={(e) => e.preventDefault()} className="max-w-lg space-y-5">
              <Field label="Name" error={fieldError("name")}>
                <Input name="name" autoComplete="name" required minLength={2} maxLength={120} />
              </Field>
              <Field label="Phone or WhatsApp" hint="With country code, so the studio can reach you." error={fieldError("phone")}>
                <Input name="phone" type="tel" autoComplete="tel" placeholder="+62 812 3456 7890" required maxLength={30} />
              </Field>
              <Field label="Email (optional)" error={fieldError("email")}>
                <Input name="email" type="email" autoComplete="email" maxLength={200} />
              </Field>
              <Field label="Note for the studio (optional)" error={fieldError("notes")}>
                <Textarea name="notes" maxLength={500} />
              </Field>
              <div aria-hidden className="absolute -left-[999rem]">
                <label>
                  Leave this empty
                  <input name="website" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              {error && !error.field && !error.slotGone && <Notice tone="danger">{error.message}</Notice>}
              <Button type="submit" variant="accent" size="lg" className="w-full" disabled={pending}>
                {pending ? "Booking…" : `Book ${slot.time}, ${formatLongDate(new Date(slot.startsAt))}`}
              </Button>
              <p className="text-sm text-ink-soft">You pay at the studio.</p>
            </form>
          </Step>
        )}
      </div>

      <aside aria-label="Your booking" className="rounded-xl bg-ink p-6 text-white lg:sticky lg:top-6">
        <h2 className="text-lg font-bold">Your booking</h2>
        <p className="mt-3">{studio?.name ?? <span className="text-white/65">No studio chosen</span>}</p>
        {chosen.length ? (
          <ul className="mt-4 space-y-2 border-t border-white/20 pt-4">
            {chosen.map((s) => (
              <li key={s.id} className="flex justify-between gap-4">
                <span>{s.name}</span>
                <span className="shrink-0 tabular-nums">{formatIDR(s.priceIdr)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-white/65">No services chosen</p>
        )}
        {slot && (
          <p className="mt-4 border-t border-white/20 pt-4">
            <span className="font-display block text-3xl text-straw">{slot.time}</span>
            <span className="mt-1 block">{formatLongDate(new Date(slot.startsAt))}</span>
            {own && <span className="mt-1 block text-sm text-white/75">{own} where you are now</span>}
          </p>
        )}
        {chosen.length > 0 && (
          <p className="mt-4 flex items-baseline justify-between border-t border-white/20 pt-4">
            <span className="text-white/75">{formatDuration(minutes)}</span>
            <span className="text-xl font-bold tabular-nums">{formatIDR(total)}</span>
          </p>
        )}
      </aside>
    </div>
  );
}

function Step({
  n,
  title,
  hint,
  ref,
  children,
}: {
  n: number;
  title: string;
  hint?: string;
  ref?: React.Ref<HTMLElement>;
  children: React.ReactNode;
}) {
  return (
    <section ref={ref} className="scroll-mt-6">
      <h2 className="flex items-center gap-3 text-2xl font-bold">
        <span aria-hidden className="grid size-9 place-items-center rounded-full bg-straw text-lg tabular-nums">
          {n}
        </span>
        {title}
      </h2>
      {hint && <p className="mt-1.5 text-ink-soft">{hint}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Choice({ children, ...input }: React.ComponentProps<"input">) {
  return (
    <label
      className={cn(
        "group flex cursor-pointer items-start gap-3.5 rounded-xl bg-surface p-4 ring-1 ring-line transition-shadow hover:ring-ink",
        "has-checked:ring-2 has-checked:ring-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-straw-deep",
      )}
    >
      <input className="sr-only" {...input} />
      <span
        aria-hidden
        className={cn(
          "mt-0.5 grid size-5 shrink-0 place-items-center border-2 border-ink/35 text-white group-has-checked:border-ink group-has-checked:bg-ink",
          input.type === "radio" ? "rounded-full" : "rounded",
        )}
      >
        <Check className="size-3.5 opacity-0 group-has-checked:opacity-100" strokeWidth={3.5} />
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}
