import "server-only";
import { alias } from "drizzle-orm/pg-core";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, or, ilike, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  bookings, bookingServices, customers, locations, payments, products, saleItems, sales, services, shifts, staff, users,
} from "@/db/schema";
import { parseTendered } from "./calc";
import { dayRange, formatDateTime, formatTime, todayStr } from "@/lib/time";
import { shiftCash } from "./checkout";

export type CatalogItem = { kind: "service" | "product"; id: string; name: string; category: string; priceIdr: number };
export type Barber = { id: string; name: string };
export type Client = { id: string; name: string; phone: string | null };
export type LoadedCheck = {
  saleId: string | null;
  receiptNo: string | null;
  booking: { id: string; label: string } | null;
  client: Client | null;
  discountIdr: number;
  tipIdr: number;
  lines: { kind: "service" | "product"; refId: string; name: string; unitPriceIdr: number; qty: number; staffId: string | null }[];
};

export async function getCatalog(): Promise<CatalogItem[]> {
  const [s, p] = await Promise.all([
    db.select().from(services).where(eq(services.active, true)).orderBy(asc(services.category), asc(services.name)),
    db.select().from(products).where(eq(products.active, true)).orderBy(asc(products.name)),
  ]);
  return [
    ...s.map((x) => ({ kind: "service" as const, id: x.id, name: x.name, category: x.category || "Services", priceIdr: x.priceIdr })),
    ...p.map((x) => ({ kind: "product" as const, id: x.id, name: x.name, category: "Products", priceIdr: x.priceIdr })),
  ];
}

export async function getBarbers(locationId: string): Promise<Barber[]> {
  return db
    .select({ id: staff.id, name: staff.name })
    .from(staff)
    .where(and(eq(staff.locationId, locationId), eq(staff.active, true)))
    .orderBy(asc(staff.name));
}

export async function getOpenShift(locationId: string) {
  const [s] = await db
    .select({ id: shifts.id, openedAt: shifts.openedAt, openingCashIdr: shifts.openingCashIdr, openedBy: users.name })
    .from(shifts)
    .leftJoin(users, eq(users.id, shifts.openedBy))
    .where(and(eq(shifts.locationId, locationId), isNull(shifts.closedAt)))
    .orderBy(desc(shifts.openedAt))
    .limit(1);
  return s ?? null;
}

/** Today's bookings that have not been charged yet. */
export async function getTodaysBookings(locationId: string) {
  const { start, end } = dayRange(todayStr());
  const rows = await db
    .select({ id: bookings.id, startsAt: bookings.startsAt, status: bookings.status, client: customers.name, barber: staff.name })
    .from(bookings)
    .leftJoin(customers, eq(customers.id, bookings.customerId))
    .leftJoin(staff, eq(staff.id, bookings.staffId))
    .leftJoin(sales, and(eq(sales.bookingId, bookings.id), inArray(sales.status, ["open", "paid"])))
    .where(and(
      eq(bookings.locationId, locationId), gte(bookings.startsAt, start), lt(bookings.startsAt, end),
      inArray(bookings.status, ["confirmed", "checked_in"]), isNull(sales.id),
    ))
    .orderBy(asc(bookings.startsAt));
  return rows.map((r) => ({ id: r.id, time: formatTime(r.startsAt), client: r.client ?? "Client", barber: r.barber, status: r.status }));
}

export async function getOpenChecks(locationId: string) {
  const rows = await db
    .select({ id: sales.id, receiptNo: sales.receiptNo, totalIdr: sales.totalIdr, client: customers.name, createdAt: sales.createdAt })
    .from(sales)
    .leftJoin(customers, eq(customers.id, sales.customerId))
    .where(and(eq(sales.locationId, locationId), eq(sales.status, "open")))
    .orderBy(desc(sales.createdAt))
    .limit(50);
  return rows.map((r) => ({ id: r.id, receiptNo: r.receiptNo, totalIdr: r.totalIdr, client: r.client, at: formatDateTime(r.createdAt) }));
}

export async function loadCheck(locationId: string, saleId: string): Promise<LoadedCheck | null> {
  const [s] = await db
    .select({ sale: sales, client: { id: customers.id, name: customers.name, phone: customers.phone }, startsAt: bookings.startsAt })
    .from(sales)
    .leftJoin(customers, eq(customers.id, sales.customerId))
    .leftJoin(bookings, eq(bookings.id, sales.bookingId))
    .where(and(eq(sales.id, saleId), eq(sales.locationId, locationId), eq(sales.status, "open")));
  if (!s) return null;
  const items = await db.select().from(saleItems).where(eq(saleItems.saleId, saleId)).orderBy(asc(saleItems.name));
  return {
    saleId: s.sale.id,
    receiptNo: s.sale.receiptNo,
    booking: s.sale.bookingId && s.startsAt ? { id: s.sale.bookingId, label: `Booking ${formatTime(s.startsAt)}` } : null,
    client: s.client,
    discountIdr: s.sale.discountIdr,
    tipIdr: s.sale.tipIdr,
    lines: items.flatMap((i) => {
      const refId = i.serviceId ?? i.productId;
      return refId
        ? [{ kind: i.serviceId ? ("service" as const) : ("product" as const), refId, name: i.name, unitPriceIdr: i.unitPriceIdr, qty: i.qty, staffId: i.staffId }]
        : [];
    }),
  };
}

export async function loadBooking(locationId: string, bookingId: string): Promise<LoadedCheck | null> {
  const [b] = await db
    .select({ booking: bookings, client: { id: customers.id, name: customers.name, phone: customers.phone } })
    .from(bookings)
    .leftJoin(customers, eq(customers.id, bookings.customerId))
    .where(and(eq(bookings.id, bookingId), eq(bookings.locationId, locationId), inArray(bookings.status, ["confirmed", "checked_in"])));
  if (!b) return null;
  const rows = await db
    .select({ serviceId: bookingServices.serviceId, priceIdr: bookingServices.priceIdr, name: services.name })
    .from(bookingServices)
    .innerJoin(services, eq(services.id, bookingServices.serviceId))
    .where(eq(bookingServices.bookingId, bookingId));
  return {
    saleId: null,
    receiptNo: null,
    booking: { id: b.booking.id, label: `Booking ${formatTime(b.booking.startsAt)}` },
    client: b.client,
    discountIdr: 0,
    tipIdr: 0,
    lines: rows.map((r) => ({ kind: "service", refId: r.serviceId, name: r.name, unitPriceIdr: r.priceIdr, qty: 1, staffId: b.booking.staffId })),
  };
}

export async function findClients(term: string): Promise<Client[]> {
  const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return db
    .select({ id: customers.id, name: customers.name, phone: customers.phone })
    .from(customers)
    .where(or(ilike(customers.name, like), ilike(customers.phone, like), ilike(customers.email, like)))
    .orderBy(asc(customers.name))
    .limit(8);
}

export async function getSalesForDay(locationId: string, date: string) {
  const { start, end } = dayRange(date);
  const rows = await db
    .select({ id: sales.id, receiptNo: sales.receiptNo, status: sales.status, totalIdr: sales.totalIdr, paidAt: sales.paidAt, createdAt: sales.createdAt, client: customers.name })
    .from(sales)
    .leftJoin(customers, eq(customers.id, sales.customerId))
    .where(and(eq(sales.locationId, locationId), or(
      and(gte(sales.paidAt, start), lt(sales.paidAt, end)),
      and(isNull(sales.paidAt), gte(sales.createdAt, start), lt(sales.createdAt, end)),
    )))
    .orderBy(desc(sql`coalesce(${sales.paidAt}, ${sales.createdAt})`))
    .limit(500);
  const ids = rows.map((r) => r.id);
  const pays = ids.length
    ? await db.select({ saleId: payments.saleId, method: payments.method }).from(payments).where(inArray(payments.saleId, ids))
    : [];
  return rows.map((r) => ({
    ...r,
    at: formatTime(r.paidAt ?? r.createdAt),
    methods: [...new Set(pays.filter((p) => p.saleId === r.id).map((p) => p.method))],
  }));
}

export async function getReceipt(locationId: string, saleId: string) {
  const cashier = alias(users, "cashier");
  const [r] = await db
    .select({ sale: sales, location: locations, client: customers.name, cashier: cashier.name })
    .from(sales)
    .innerJoin(locations, eq(locations.id, sales.locationId))
    .leftJoin(customers, eq(customers.id, sales.customerId))
    .leftJoin(cashier, eq(cashier.id, sales.cashierId))
    .where(and(eq(sales.id, saleId), eq(sales.locationId, locationId)));
  if (!r) return null;
  const [items, pays] = await Promise.all([
    db
      .select({ id: saleItems.id, name: saleItems.name, qty: saleItems.qty, unitPriceIdr: saleItems.unitPriceIdr, discountIdr: saleItems.discountIdr, totalIdr: saleItems.totalIdr, barber: staff.name })
      .from(saleItems)
      .leftJoin(staff, eq(staff.id, saleItems.staffId))
      .where(eq(saleItems.saleId, saleId))
      .orderBy(asc(saleItems.name)),
    db.select().from(payments).where(eq(payments.saleId, saleId)).orderBy(asc(payments.paidAt), desc(payments.amountIdr)),
  ]);
  return {
    ...r,
    at: formatDateTime(r.sale.paidAt ?? r.sale.createdAt),
    items,
    payments: pays.map((p) => ({
      id: p.id,
      method: p.method,
      amountIdr: p.amountIdr,
      tenderedIdr: p.method === "cash" ? parseTendered(p.reference) : null,
      reference: p.method === "cash" ? null : p.reference,
    })),
  };
}
export type Receipt = NonNullable<Awaited<ReturnType<typeof getReceipt>>>;

export async function getShiftReport(locationId: string) {
  const shift = await getOpenShift(locationId);
  const past = await db
    .select({ id: shifts.id, openedAt: shifts.openedAt, closedAt: shifts.closedAt, expectedCashIdr: shifts.expectedCashIdr, countedCashIdr: shifts.countedCashIdr })
    .from(shifts)
    .where(and(eq(shifts.locationId, locationId), isNotNull(shifts.closedAt)))
    .orderBy(desc(shifts.closedAt))
    .limit(10);
  const closed = past.map((p) => ({
    id: p.id,
    opened: formatDateTime(p.openedAt),
    closed: p.closedAt ? formatDateTime(p.closedAt) : "",
    expectedCashIdr: p.expectedCashIdr ?? 0,
    countedCashIdr: p.countedCashIdr ?? 0,
  }));
  if (!shift) return { shift: null, closed };

  const [byMethod, [count], cash] = await Promise.all([
    db
      .select({ method: payments.method, total: sql<string>`sum(${payments.amountIdr})` })
      .from(payments)
      .where(eq(payments.shiftId, shift.id))
      .groupBy(payments.method),
    db
      .select({ n: sql<string>`count(*)`, tips: sql<string>`coalesce(sum(${sales.tipIdr}), 0)` })
      .from(sales)
      .where(and(eq(sales.shiftId, shift.id), ne(sales.status, "refunded"))),
    shiftCash(db, shift.id),
  ]);
  return {
    shift: {
      openedBy: shift.openedBy,
      opened: formatDateTime(shift.openedAt),
      openingCashIdr: shift.openingCashIdr,
      cashIdr: cash,
      expectedCashIdr: shift.openingCashIdr + cash,
      methods: byMethod.map((m) => ({ method: m.method, totalIdr: Number(m.total) })),
      salesCount: Number(count.n),
      tipsIdr: Number(count.tips),
    },
    closed,
  };
}
