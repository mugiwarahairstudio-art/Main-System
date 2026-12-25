"use server";
import { cookies } from "next/headers";
import { refresh, revalidatePath } from "next/cache";
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, pgErrorCode, type DbOrTx } from "@/db";
import { bookings, customers, expenses, locations, payments, products, sales, services, shifts, staff, tills, timeOff, users, type WeekHours } from "@/db/schema";
import { ACTIVE_STATUSES, createBooking, getAvailability, normalizePhone, rescheduleBooking, setBookingStatus as changeBookingStatus } from "@/lib/booking";
import { hashPassword, MIN_PASSWORD_LENGTH } from "@/lib/password";
import { setSetting } from "@/lib/settings";
import { hashStaffCode, isStaffCode } from "@/lib/staff-code";
import { WEEKDAYS } from "@/lib/time";
import { adminContext, checkLocation, LOCATION_COOKIE, ownerContext } from "./access";
import { atTime, isDayKey } from "./dates";
import { checkbox, optionalId, optionalText, rupiah, text, toState, UserError, type ActionState } from "./forms";

const values = (fd: FormData) => Object.fromEntries(fd.entries());
const dayField = z.string().refine(isDayKey, "Pick a valid date");
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time such as 14:30");
const whole = (label: string, min: number, max: number) => z.coerce.number({ error: `${label} must be a number` }).int(`${label} must be a whole number`).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`);
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"));
const optionalEmail = z.union([z.literal("").transform(() => null), email]).optional().transform((v) => v ?? null);

/** Runs a write, refreshes the page, and reports a problem as text instead of crashing the screen. */
async function save(run: () => Promise<string | void>): Promise<ActionState> {
  try {
    const message = await run();
    refresh();
    return { ok: true, message: message ?? "Saved" };
  } catch (e) {
    return toState(e);
  }
}

export async function selectLocation(id: string) {
  const ctx = await adminContext();
  const jar = await cookies();
  if (ctx.allowed.some((l) => l.id === id)) {
    jar.set(LOCATION_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: Boolean(process.env.VERCEL), path: "/admin", maxAge: 60 * 60 * 24 * 365 });
  } else {
    jar.delete({ name: LOCATION_COOKIE, path: "/admin" });
  }
  refresh();
}

/* Services, products, staff, customers */

const serviceInput = z.object({ id: optionalId, name: text("Name"), category: optionalText(80), description: optionalText(), durationMin: whole("Duration", 5, 600), priceIdr: rupiah, active: checkbox });
export async function saveService(_: ActionState, fd: FormData) {
  await adminContext();
  return save(async () => {
    const { id, ...raw } = serviceInput.parse(values(fd));
    const v = { ...raw, category: raw.category ?? "Other" };
    if (id) await db.update(services).set(v).where(eq(services.id, id));
    else await db.insert(services).values(v);
    revalidatePath("/", "layout"); // the public site shows services too
  });
}

const productInput = z.object({ id: optionalId, name: text("Name"), sku: optionalText(80), priceIdr: rupiah, active: checkbox });
export async function saveProduct(_: ActionState, fd: FormData) {
  await adminContext();
  return save(async () => {
    const { id, ...v } = productInput.parse(values(fd));
    if (id) await db.update(products).set(v).where(eq(products.id, id));
    else await db.insert(products).values(v);
  });
}

const customerInput = z.object({ id: optionalId, name: text("Name"), phone: optionalText(40), email: optionalEmail, notes: optionalText() });
export async function saveCustomer(_: ActionState, fd: FormData) {
  await adminContext();
  return save(async () => {
    const { id, ...raw } = customerInput.parse(values(fd));
    const v = { ...raw, phone: raw.phone && normalizePhone(raw.phone) };
    if (id) await db.update(customers).set(v).where(eq(customers.id, id));
    else await db.insert(customers).values(v);
  });
}

/* Money */

const expenseInput = z.object({ id: optionalId, locationId: z.uuid("Pick a location"), category: text("Category", 80), amountIdr: rupiah.refine((n) => n > 0, "Enter an amount above zero"), spentOn: dayField, note: optionalText(500) });
export async function saveExpense(_: ActionState, fd: FormData) {
  const ctx = await ownerContext();
  return save(async () => {
    const { id, ...v } = expenseInput.parse(values(fd));
    checkLocation(ctx, v.locationId);
    if (id) await db.update(expenses).set(v).where(eq(expenses.id, id));
    else await db.insert(expenses).values({ ...v, createdBy: ctx.session.userId });
  });
}
export async function deleteExpense(_: ActionState, fd: FormData) {
  await ownerContext();
  return save(async () => {
    await db.delete(expenses).where(eq(expenses.id, z.uuid().parse(fd.get("id"))));
    return "Deleted";
  });
}

/** Locks the location first, as the POS does, so a sale and a cash drawer never change under each other. */
async function lockSale(tx: DbOrTx, ctx: Awaited<ReturnType<typeof adminContext>>, id: string) {
  const [found] = await tx.select({ locationId: sales.locationId }).from(sales).where(eq(sales.id, id));
  if (!found) throw new UserError("That sale no longer exists.");
  checkLocation(ctx, found.locationId);
  await tx.select({ id: locations.id }).from(locations).where(eq(locations.id, found.locationId)).for("update");
  const [sale] = await tx.select().from(sales).where(eq(sales.id, id)).for("update");
  return sale;
}

export async function refundSale(_: ActionState, fd: FormData) {
  const ctx = await adminContext();
  return save(async () => {
    const id = z.uuid().parse(fd.get("id"));
    const reason = text("Reason", 200).parse(fd.get("reason") ?? "");
    await db.transaction(async (tx) => {
      const sale = await lockSale(tx, ctx, id);
      if (sale.status !== "paid") throw new UserError("Only a paid sale can be refunded.");
      const paid = await tx.select({ method: payments.method, amount: sql<number>`sum(${payments.amountIdr})`.mapWith(Number) }).from(payments).where(eq(payments.saleId, id)).groupBy(payments.method);
      if (!paid.length && sale.totalIdr > 0) throw new UserError("This sale was imported without payment details, so it cannot be refunded here.");
      const now = new Date();
      // The money leaves today's drawer, not the one the sale was made in.
      const [shift] = await tx.select({ id: shifts.id }).from(shifts).where(and(eq(shifts.locationId, sale.locationId), isNull(shifts.closedAt)));
      if (!shift && paid.some((p) => p.method === "cash" && p.amount > 0)) throw new UserError("Open the cash drawer in the POS first, because this refund takes cash out of it.");
      const rows = paid.filter((p) => p.amount > 0).map((p) => ({ saleId: id, shiftId: shift?.id ?? null, method: p.method, amountIdr: -p.amount, reference: `Refund: ${reason}`, paidAt: now }));
      if (rows.length) await tx.insert(payments).values(rows);
      await tx.update(sales).set({ status: "refunded" }).where(eq(sales.id, id));
    });
    return "Refund recorded. Return the money to the client by the same method.";
  });
}
export async function voidSale(_: ActionState, fd: FormData) {
  const ctx = await adminContext();
  return save(async () => {
    const id = z.uuid().parse(fd.get("id"));
    await db.transaction(async (tx) => {
      const sale = await lockSale(tx, ctx, id);
      const [taken] = await tx.select({ id: payments.id }).from(payments).where(eq(payments.saleId, id)).limit(1);
      if (sale.status !== "open" || taken) throw new UserError("Only an open check with no payments can be voided. Refund it instead.");
      await tx.update(sales).set({ status: "void" }).where(eq(sales.id, id));
    });
    return "Check voided";
  });
}

/* Bookings */

async function ownBooking(id: unknown) {
  const ctx = await adminContext();
  const [b] = await db.select().from(bookings).where(eq(bookings.id, z.uuid().parse(id)));
  if (!b) throw new UserError("That booking no longer exists.");
  checkLocation(ctx, b.locationId);
  return b;
}
export async function setBookingStatus(_: ActionState, fd: FormData) {
  await adminContext();
  return save(async () => {
    const b = await ownBooking(fd.get("id"));
    const status = z.enum(["confirmed", "checked_in", "completed", "cancelled", "no_show"]).parse(fd.get("status"));
    const r = await changeBookingStatus(b.id, status);
    if (!r.ok) throw new UserError(r.message);
    return "Booking updated";
  });
}
export async function moveBooking(_: ActionState, fd: FormData) {
  await adminContext();
  return save(async () => {
    const b = await ownBooking(fd.get("id"));
    const v = z.object({ date: dayField, time: clock, staffId: z.uuid("Pick a stylist"), notes: optionalText() }).parse(values(fd));
    const startsAt = atTime(v.date, v.time);
    if (+startsAt !== +b.startsAt || v.staffId !== b.staffId) {
      const r = await rescheduleBooking(b.id, { startsAt, staffId: v.staffId, allowOutsideHours: true });
      if (!r.ok) throw new UserError(r.message);
    }
    await db.update(bookings).set({ notes: v.notes }).where(eq(bookings.id, b.id));
    return "Booking updated";
  });
}

export type SlotOption = { startsAt: string; time: string; staffIds: string[] };
const slotQuery = z.object({ locationId: z.uuid(), serviceIds: z.array(z.uuid()).min(1).max(8), staffId: optionalId, date: dayField });
export async function loadSlots(input: z.input<typeof slotQuery>): Promise<SlotOption[]> {
  const ctx = await adminContext();
  const q = slotQuery.parse(input);
  checkLocation(ctx, q.locationId);
  return getAvailability(q);
}
export async function addBooking(_: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await adminContext();
  return save(async () => {
    const v = z.object({ locationId: z.uuid("Pick a location"), staffId: optionalId, date: dayField, time: clock, name: text("Client name", 120), phone: optionalText(40), email: optionalEmail, notes: optionalText(1000) }).parse(values(fd));
    checkLocation(ctx, v.locationId);
    const serviceIds = z.array(z.uuid()).min(1, "Choose at least one service").max(8, "Choose up to 8 services").parse(fd.getAll("serviceIds"));
    if (v.phone && !/^\+?[\d\s().-]{6,}$/.test(v.phone)) throw new UserError("Enter a valid phone number.");
    const r = await createBooking({ locationId: v.locationId, staffId: v.staffId, serviceIds, startsAt: atTime(v.date, v.time), customer: { name: v.name, phone: v.phone, email: v.email }, notes: v.notes, source: "admin", allowOutsideHours: true });
    if (!r.ok) throw new UserError(r.message);
    return "Booking added";
  });
}

/* Staff, locations, logins and settings */

/** Reads the seven open/close pairs of the hours table. A blank day is a day off. */
function readHours(fd: FormData): WeekHours {
  const hours: WeekHours = {};
  for (const d of WEEKDAYS) {
    const open = String(fd.get(`open-${d}`) ?? ""), close = String(fd.get(`close-${d}`) ?? "");
    if (!open && !close) hours[d] = null;
    else {
      const v = { open: clock.parse(open), close: clock.parse(close) };
      if (v.open >= v.close) throw new UserError("Closing time must be after opening time.");
      hours[d] = v;
    }
  }
  return hours;
}

async function upcomingFor(staffId: string) {
  const [r] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(bookings)
    .where(and(eq(bookings.staffId, staffId), inArray(bookings.status, [...ACTIVE_STATUSES]), gt(bookings.endsAt, new Date())));
  return r.n;
}

const httpsUrl = z.string().trim().max(1000).optional().transform((v) => v || null)
  .refine((v) => v === null || (URL.canParse(v) && new URL(v).protocol === "https:"), "Links must start with https://");
const staffInput = z.object({
  id: optionalId, name: text("Name", 120), locationId: z.uuid("Pick a location"), bio: optionalText(), sameHours: checkbox, active: checkbox,
  photoUrl: z.string().trim().max(1000).optional().transform((v) => v || null)
    .refine((v) => v === null || /^\/(?!\/)/.test(v) || (URL.canParse(v) && new URL(v).protocol === "https:"), "The photo link must start with https://"),
  commissionPct: z.coerce.number({ error: "Commission must be a number" }).min(0, "Commission must be 0 or more").max(100, "Commission must be 100 or less"),
});
export async function saveStaff(_: ActionState, fd: FormData) {
  const ctx = await adminContext();
  return save(async () => {
    const { id, sameHours, ...raw } = staffInput.parse(values(fd));
    checkLocation(ctx, raw.locationId);
    const v = { ...raw, workingHours: sameHours ? null : readHours(fd) };
    if (id) {
      const [was] = await db.select().from(staff).where(eq(staff.id, id));
      if (!was) throw new UserError("That person no longer exists.");
      checkLocation(ctx, was.locationId);
      if (!ctx.isOwner) v.commissionPct = was.commissionPct;
      if (was.locationId !== v.locationId || (was.active && !v.active)) {
        const n = await upcomingFor(id);
        if (n) throw new UserError(`${was.name} has ${n} upcoming ${n === 1 ? "booking" : "bookings"}. Move or cancel ${n === 1 ? "it" : "them"} first.`);
      }
      await db.update(staff).set(v).where(eq(staff.id, id));
    } else {
      await db.insert(staff).values(ctx.isOwner ? v : { ...v, commissionPct: 0 });
    }
    revalidatePath("/", "layout");
  });
}

export async function addTimeOff(_: ActionState, fd: FormData) {
  const ctx = await adminContext();
  return save(async () => {
    const v = z.object({ staffId: z.uuid(), fromDate: dayField, fromTime: clock, toDate: dayField, toTime: clock, reason: optionalText(200) }).parse(values(fd));
    const [person] = await db.select().from(staff).where(eq(staff.id, v.staffId));
    if (!person) throw new UserError("That person no longer exists.");
    checkLocation(ctx, person.locationId);
    const startsAt = atTime(v.fromDate, v.fromTime), endsAt = atTime(v.toDate, v.toTime);
    if (endsAt <= startsAt) throw new UserError("Time off must end after it starts.");
    await db.insert(timeOff).values({ staffId: v.staffId, startsAt, endsAt, reason: v.reason });
  });
}
export async function deleteTimeOff(_: ActionState, fd: FormData) {
  const ctx = await adminContext();
  return save(async () => {
    const [row] = await db.select({ id: timeOff.id, locationId: staff.locationId }).from(timeOff).innerJoin(staff, eq(staff.id, timeOff.staffId)).where(eq(timeOff.id, z.uuid().parse(fd.get("id"))));
    if (!row) return;
    checkLocation(ctx, row.locationId);
    await db.delete(timeOff).where(eq(timeOff.id, row.id));
  });
}

const locationInput = z.object({
  id: optionalId, name: text("Name", 120), address: optionalText(500), phone: optionalText(40), mapsUrl: httpsUrl, active: checkbox,
  receiptPrefix: z.string().trim().max(10, "Use at most 10 characters for the receipt prefix"),
});
export async function saveLocation(_: ActionState, fd: FormData) {
  await ownerContext();
  return save(async () => {
    const { id, ...raw } = locationInput.parse(values(fd));
    const v = { ...raw, openingHours: readHours(fd) };
    if (id) await db.update(locations).set(v).where(eq(locations.id, id));
    else {
      const slug = v.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (!slug) throw new UserError("Use at least one letter or number in the name.");
      await db.insert(locations).values({ ...v, slug });
    }
    revalidatePath("/", "layout");
  });
}

const loginInput = z.object({
  id: optionalId, name: text("Name", 120), email: optionalEmail, role: z.enum(["owner", "manager", "cashier"]), locationId: optionalId, active: checkbox,
  password: z.string().max(500).refine((p) => p === "" || p.length >= MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters for the password`),
  code: z.string().trim().refine((c) => c === "" || isStaffCode(c), "The POS code must be 4 digits"),
});
export async function saveLogin(_: ActionState, fd: FormData) {
  const ctx = await ownerContext();
  return save(async () => {
    const { id, password, code, ...raw } = loginInput.parse(values(fd));
    const v = { ...raw, locationId: raw.role === "owner" ? null : raw.locationId };
    if (id === ctx.session.userId && (v.role !== "owner" || !v.active)) throw new UserError("You cannot remove your own owner access. Ask another owner to do it.");
    const [old] = id ? await db.select().from(users).where(eq(users.id, id)) : [];
    if (id && !old) throw new UserError("That login no longer exists.");
    const hasPassword = Boolean(password || old?.passwordHash);
    if (v.role !== "cashier" && !(v.email && hasPassword)) throw new UserError("Owners and managers need an email and a password for the dashboard.");
    if (Boolean(v.email) !== hasPassword) throw new UserError("Fill in both the email and the password, or leave both empty.");
    if (!v.email && !code && !old?.codeHash) throw new UserError("Set a 4-digit POS code for this person.");
    const secrets = {
      ...(password ? { passwordHash: await hashPassword(password) } : {}),
      ...(code ? { codeHash: hashStaffCode(code) } : {}),
    };
    try {
      if (id) await db.update(users).set({ ...v, ...secrets }).where(eq(users.id, id));
      else await db.insert(users).values({ ...v, ...secrets });
    } catch (e) {
      if (pgErrorCode(e) !== "23505") throw e;
      throw new UserError(code ? "That code or email can't be used. Choose a different one." : "Another login already uses that email.");
    }
  });
}

export async function removeTill(_: ActionState, fd: FormData) {
  await ownerContext();
  return save(async () => {
    await db.delete(tills).where(eq(tills.id, z.uuid().parse(fd.get("id"))));
    return "Removed";
  });
}

export async function saveSettings(_: ActionState, fd: FormData) {
  await ownerContext();
  return save(async () => {
    const v = z.object({
      taxRatePct: z.coerce.number({ error: "Tax must be a number" }).min(0, "Tax must be 0 or more").max(100, "Tax must be 100 or less"),
      taxLabel: text("Tax name", 40), receiptHeader: z.string().trim().max(500), receiptFooter: z.string().trim().max(500),
    }).parse(values(fd));
    await db.transaction(async (tx) => {
      await setSetting("taxRatePct", v.taxRatePct, tx);
      await setSetting("taxLabel", v.taxLabel, tx);
      await setSetting("receiptHeader", v.receiptHeader, tx);
      await setSetting("receiptFooter", v.receiptFooter, tx);
    });
  });
}
