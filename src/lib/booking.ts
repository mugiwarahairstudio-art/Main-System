import "server-only";
import { and, asc, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, pgErrorCode, type DbOrTx } from "@/db";
import {
  bookings,
  bookingServices,
  bookingSource,
  customers,
  locations,
  services,
  staff,
  timeOff,
  type Booking,
  type BookingStatus,
  type Location,
  type Staff,
} from "@/db/schema";
import { addDays, businessDateTime, dateRange, toBusinessDate, weekdayOf, type DateStr } from "@/lib/time";

export const SLOT_STEP_MIN = 30;
/** How far ahead the public site takes bookings. */
export const WEB_HORIZON_DAYS = 90;
/** The public site stops offering a slot this long before it starts. */
export const WEB_LEAD_MIN = 60;
/** Bookings in these states hold their time. Matches the database constraint. */
export const ACTIVE_STATUSES = ["confirmed", "checked_in"] as const satisfies readonly BookingStatus[];

const MIN = 60_000;

export type Slot = {
  /** ISO instant; pass it back as createBooking's startsAt. */
  startsAt: string;
  /** Business-local "HH:mm". */
  time: string;
  /** Staff who are free for the whole appointment. */
  staffIds: string[];
};
export type DayAvailability = { date: DateStr; slots: Slot[] };

type Window = { start: number; end: number };

/** The span a staff member can work on a day: their hours cut to the location's opening hours. */
function workWindow(location: Location, member: Staff, date: DateStr): Window | null {
  const day = weekdayOf(date);
  const shop = location.openingHours[day];
  const own = member.workingHours ? member.workingHours[day] : shop;
  if (!shop || !own) return null;
  const start = Math.max(+businessDateTime(date, shop.open), +businessDateTime(date, own.open));
  const end = Math.min(+businessDateTime(date, shop.close), +businessDateTime(date, own.close));
  return start < end ? { start, end } : null;
}

async function loadServices(serviceIds: string[], on: DbOrTx) {
  const ids = [...new Set(serviceIds)];
  if (!ids.length) return null;
  const rows = await on
    .select()
    .from(services)
    .where(and(inArray(services.id, ids), eq(services.active, true)));
  return rows.length === ids.length ? rows : null;
}

/** Everything that blocks time for these staff between two instants. */
async function loadBusy(staffIds: string[], start: Date, end: Date, ignoreBookingId?: string) {
  const busy = new Map<string, Window[]>(staffIds.map((id) => [id, []]));
  if (!staffIds.length) return busy;
  const [booked, off] = await Promise.all([
    db
      .select({ id: bookings.id, staffId: bookings.staffId, startsAt: bookings.startsAt, endsAt: bookings.endsAt })
      .from(bookings)
      .where(
        and(
          inArray(bookings.staffId, staffIds),
          inArray(bookings.status, [...ACTIVE_STATUSES]),
          lt(bookings.startsAt, end),
          gt(bookings.endsAt, start),
        ),
      ),
    db
      .select({ staffId: timeOff.staffId, startsAt: timeOff.startsAt, endsAt: timeOff.endsAt })
      .from(timeOff)
      .where(and(inArray(timeOff.staffId, staffIds), lt(timeOff.startsAt, end), gt(timeOff.endsAt, start))),
  ]);
  for (const b of booked) if (b.id !== ignoreBookingId) busy.get(b.staffId)!.push({ start: +b.startsAt, end: +b.endsAt });
  for (const o of off) busy.get(o.staffId)!.push({ start: +o.startsAt, end: +o.endsAt });
  return busy;
}

/**
 * Queues writers for one staff member's calendar. Without it, simultaneous inserts of the same time wait on each
 * other inside the exclusion constraint and Postgres aborts one as a deadlock.
 */
const lockCalendar = (staffId: string, tx: DbOrTx) =>
  tx.select({ id: staff.id }).from(staff).where(eq(staff.id, staffId)).for("no key update");

/** Exclusion violation, or a deadlock between two overlapping writes. Either way the time is gone. */
const isConflict = (e: unknown) => ["23P01", "40P01"].includes(pgErrorCode(e) ?? "");

const isFree = (busy: Window[], start: number, end: number) => !busy.some((b) => b.start < end && b.end > start);

type AvailabilityQuery = {
  locationId: string;
  serviceIds: string[];
  /** Omit or null for "anyone". */
  staffId?: string | null;
  /** Hide slots starting sooner than this many minutes from now. Default 0. */
  leadMin?: number;
};

/** Open slots for each day from `from` to `to`, both included. Days without openings have empty `slots`. */
export async function getAvailabilityRange(
  q: AvailabilityQuery & { from: DateStr; to: DateStr },
): Promise<{ durationMin: number; days: DayAvailability[] }> {
  const [[location], team, chosen] = await Promise.all([
    db.select().from(locations).where(and(eq(locations.id, q.locationId), eq(locations.active, true))),
    db
      .select()
      .from(staff)
      .where(
        and(
          eq(staff.locationId, q.locationId),
          eq(staff.active, true),
          q.staffId ? eq(staff.id, q.staffId) : undefined,
        ),
      )
      .orderBy(asc(staff.name)),
    loadServices(q.serviceIds, db),
  ]);
  if (!location || !chosen) return { durationMin: 0, days: [] };

  const durationMin = chosen.reduce((sum, s) => sum + s.durationMin, 0);
  const { start, end } = dateRange(q.from, q.to);
  const busy = await loadBusy(team.map((s) => s.id), start, end);
  const earliest = Date.now() + (q.leadMin ?? 0) * MIN;

  const days: DayAvailability[] = [];
  for (let date = q.from; date <= q.to; date = addDays(date, 1)) {
    const midnight = +businessDateTime(date);
    const byStart = new Map<number, string[]>();
    for (const member of team) {
      const window = workWindow(location, member, date);
      if (!window) continue;
      const step = SLOT_STEP_MIN * MIN;
      let t = midnight + Math.ceil((window.start - midnight) / step) * step;
      for (; t + durationMin * MIN <= window.end; t += step) {
        if (t < earliest || !isFree(busy.get(member.id)!, t, t + durationMin * MIN)) continue;
        byStart.set(t, [...(byStart.get(t) ?? []), member.id]);
      }
    }
    const slots = [...byStart].sort(([a], [b]) => a - b).map(([t, staffIds]) => {
      const minutes = (t - midnight) / MIN;
      const hhmm = [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, "0")).join(":");
      return { startsAt: new Date(t).toISOString(), time: hhmm, staffIds };
    });
    days.push({ date, slots });
  }
  return { durationMin, days };
}

/** Open slots for one business day. */
export async function getAvailability(q: AvailabilityQuery & { date: DateStr }): Promise<Slot[]> {
  const { days } = await getAvailabilityRange({ ...q, from: q.date, to: q.date });
  return days[0]?.slots ?? [];
}

const blankToNull = (v: unknown) => (typeof v === "string" && !v.trim() ? null : v);
const optionalText = (max: number) => z.preprocess(blankToNull, z.string().trim().max(max).nullish());

export const customerInput = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120),
  phone: z.preprocess(
    blankToNull,
    z.string().trim().max(40).regex(/^\+?[\d\s().-]{6,}$/, "Enter a valid phone number").nullish(),
  ),
  email: z.preprocess(blankToNull, z.string().trim().toLowerCase().max(200).pipe(z.email("Enter a valid email")).nullish()),
});

export const createBookingInput = z.object({
  locationId: z.uuid(),
  serviceIds: z.array(z.uuid()).min(1, "Choose at least one service").max(8),
  /** Null or omitted assigns any free staff member. */
  staffId: z.uuid().nullish(),
  startsAt: z.coerce.date(),
  /** An existing customer, or details to find or create one. */
  customer: z.union([z.object({ id: z.uuid() }), customerInput]),
  source: z.enum(bookingSource.enumValues),
  notes: optionalText(1000),
  /** Staff may book outside opening hours (POS/admin only; ignored for web). Double booking is still refused. */
  allowOutsideHours: z.boolean().default(false),
});
export type CreateBookingInput = z.input<typeof createBookingInput>;

export type BookingResult =
  | { ok: true; booking: Booking }
  | { ok: false; error: "invalid" | "slot_taken" | "not_available"; message: string };

const fail = (error: "invalid" | "slot_taken" | "not_available", message: string): BookingResult => ({
  ok: false,
  error,
  message,
});
const SLOT_TAKEN = "That time was just taken. Please choose another.";

/** "0812-345", "62 812 345" and "+62 812 345" all become "+62812345", so the same number always matches. */
export const normalizePhone = (phone: string) =>
  phone
    .replace(/[^\d+]/g, "")
    .replace(/^00/, "+")
    .replace(/^(?:0|62)(?=8)/, "+62");

async function resolveCustomer(input: z.output<typeof createBookingInput>["customer"], on: DbOrTx) {
  if ("id" in input) {
    const [found] = await on.select({ id: customers.id }).from(customers).where(eq(customers.id, input.id));
    return found?.id ?? null;
  }
  const phone = input.phone ? normalizePhone(input.phone) : null;
  const email = input.email ?? null;
  if (phone || email) {
    // Name must match too, so a shared phone never files a booking under someone else.
    const [found] = await on
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(
          sql`lower(${customers.name}) = ${input.name.toLowerCase()}`,
          or(phone ? eq(customers.phone, phone) : undefined, email ? eq(customers.email, email) : undefined),
        ),
      )
      .limit(1);
    if (found) return found.id;
  }
  const [created] = await on.insert(customers).values({ name: input.name, phone, email }).returning({ id: customers.id });
  return created.id;
}

/**
 * The only way to create a booking. The caller checks roles and location access for admin/POS sources.
 * The database's exclusion constraint decides races, so two simultaneous requests can never both win.
 */
export async function createBooking(raw: CreateBookingInput): Promise<BookingResult> {
  const parsed = createBookingInput.safeParse(raw);
  if (!parsed.success) return fail("invalid", parsed.error.issues[0].message);
  const input = parsed.data;
  const isWeb = input.source === "web";
  const enforceHours = isWeb || !input.allowOutsideHours;

  const [[location], team, chosen] = await Promise.all([
    db.select().from(locations).where(and(eq(locations.id, input.locationId), eq(locations.active, true))),
    db
      .select()
      .from(staff)
      .where(
        and(
          eq(staff.locationId, input.locationId),
          eq(staff.active, true),
          input.staffId ? eq(staff.id, input.staffId) : undefined,
        ),
      ),
    loadServices(input.serviceIds, db),
  ]);
  if (!location) return fail("invalid", "Choose a studio.");
  if (!chosen) return fail("invalid", "One of these services is no longer offered.");
  if (!team.length) return fail("not_available", "No stylist is available for this booking.");

  const start = +input.startsAt;
  const end = start + chosen.reduce((sum, s) => sum + s.durationMin, 0) * MIN;
  const date = toBusinessDate(input.startsAt);
  if (isWeb) {
    if (start % (SLOT_STEP_MIN * MIN)) return fail("invalid", "Choose one of the listed times.");
    if (start < Date.now() + WEB_LEAD_MIN * MIN) return fail("not_available", "That time is too soon to book online.");
    if (date > addDays(toBusinessDate(new Date()), WEB_HORIZON_DAYS))
      return fail("not_available", "That date is too far ahead to book online.");
  }

  const working = team.filter((member) => {
    if (!enforceHours) return true;
    const window = workWindow(location, member, date);
    return window && window.start <= start && window.end >= end;
  });
  if (!working.length) return fail("not_available", "That time is outside working hours.");

  const { start: dayStart, end: dayEnd } = dateRange(date);
  const busy = await loadBusy(working.map((s) => s.id), dayStart, new Date(Math.max(+dayEnd, end)));
  // Spread "anyone" bookings to whoever has the least booked that day.
  const load = (id: string) => busy.get(id)!.reduce((sum, b) => sum + b.end - b.start, 0);
  const candidates = working.filter((s) => isFree(busy.get(s.id)!, start, end)).sort((a, b) => load(a.id) - load(b.id));

  for (const member of candidates) {
    try {
      return await db.transaction(async (tx) => {
        await lockCalendar(member.id, tx);
        const customerId = await resolveCustomer(input.customer, tx);
        if (!customerId) return fail("invalid", "That customer no longer exists.");
        const [booking] = await tx
          .insert(bookings)
          .values({
            locationId: location.id,
            staffId: member.id,
            customerId,
            startsAt: input.startsAt,
            endsAt: new Date(end),
            source: input.source,
            notes: input.notes ?? null,
          })
          .returning();
        await tx.insert(bookingServices).values(
          chosen.map((s) => ({
            bookingId: booking.id,
            serviceId: s.id,
            priceIdr: s.priceIdr,
            durationMin: s.durationMin,
          })),
        );
        return { ok: true as const, booking };
      });
    } catch (e) {
      // Someone else took this person's time between our check and the insert: try the next free one.
      if (!isConflict(e)) throw e;
    }
  }
  return fail("slot_taken", SLOT_TAKEN);
}

/** Moves a booking, keeping its length. The caller checks roles and location access. */
export async function rescheduleBooking(
  bookingId: string,
  change: { startsAt: Date; staffId?: string; allowOutsideHours?: boolean },
): Promise<BookingResult> {
  const [current] = await db.select().from(bookings).where(eq(bookings.id, bookingId));
  if (!current) return fail("invalid", "That booking no longer exists.");
  if (!(ACTIVE_STATUSES as readonly string[]).includes(current.status))
    return fail("invalid", "Only upcoming bookings can be moved.");
  const start = +change.startsAt;
  if (Number.isNaN(start)) return fail("invalid", "Choose a valid time.");
  const end = start + (+current.endsAt - +current.startsAt);
  const staffId = change.staffId ?? current.staffId;

  const [[location], [member]] = await Promise.all([
    db.select().from(locations).where(eq(locations.id, current.locationId)),
    db
      .select()
      .from(staff)
      .where(and(eq(staff.id, staffId), eq(staff.locationId, current.locationId), eq(staff.active, true))),
  ]);
  if (!member) return fail("invalid", "Choose a stylist from this studio.");
  if (!change.allowOutsideHours) {
    const window = workWindow(location, member, toBusinessDate(change.startsAt));
    if (!window || window.start > start || window.end < end)
      return fail("not_available", "That time is outside working hours.");
  }
  const busy = await loadBusy([staffId], change.startsAt, new Date(end), bookingId);
  if (!isFree(busy.get(staffId)!, start, end)) return fail("slot_taken", SLOT_TAKEN);
  try {
    const [booking] = await db.transaction(async (tx) => {
      await lockCalendar(staffId, tx);
      return tx
        .update(bookings)
        .set({ startsAt: change.startsAt, endsAt: new Date(end), staffId })
        .where(eq(bookings.id, bookingId))
        .returning();
    });
    return { ok: true, booking };
  } catch (e) {
    if (isConflict(e)) return fail("slot_taken", SLOT_TAKEN);
    throw e;
  }
}

/** Changes a booking's status. Reviving a cancelled booking fails if its time has been taken since. */
export async function setBookingStatus(bookingId: string, status: BookingStatus, on: DbOrTx = db): Promise<BookingResult> {
  try {
    const [booking] = await on.update(bookings).set({ status }).where(eq(bookings.id, bookingId)).returning();
    return booking ? { ok: true, booking } : fail("invalid", "That booking no longer exists.");
  } catch (e) {
    if (isConflict(e)) return fail("slot_taken", SLOT_TAKEN);
    throw e;
  }
}

/** Active locations, for pickers. */
export const listLocations = () =>
  db.select().from(locations).where(eq(locations.active, true)).orderBy(asc(locations.createdAt), asc(locations.slug));
