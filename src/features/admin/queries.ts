import "server-only";
import { and, asc, desc, eq, gte, inArray, lt, lte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, bookingServices, customers, expenses, payments, saleItems, sales, services, staff } from "@/db/schema";
import { addDays, dayStart, type Range } from "./dates";

const num = (x: ReturnType<typeof sql>) => sql<number>`coalesce(${x}, 0)`.mapWith(Number);

/** Paid sales in a range of studio days. This is the one definition of revenue used across the admin. */
function paidIn(ids: string[], r: Pick<Range, "from" | "to">) {
  return and(
    eq(sales.status, "paid"),
    inArray(sales.locationId, ids),
    gte(sales.paidAt, dayStart(r.from)),
    lt(sales.paidAt, dayStart(addDays(r.to, 1))),
  );
}

export async function salesTotals(ids: string[], r: Pick<Range, "from" | "to">) {
  const [t] = await db
    .select({
      count: sql<number>`count(*)`.mapWith(Number),
      revenue: num(sql`sum(${sales.totalIdr})`),
      net: num(sql`sum(${sales.subtotalIdr} - ${sales.discountIdr})`),
      discount: num(sql`sum(${sales.discountIdr})`),
      tax: num(sql`sum(${sales.taxIdr})`),
      tip: num(sql`sum(${sales.tipIdr})`),
    })
    .from(sales)
    .where(paidIn(ids, r));
  return t;
}

export async function revenueByPeriod(ids: string[], r: Pick<Range, "from" | "to">, unit: "day" | "month") {
  const local = sql`(${sales.paidAt} at time zone 'Asia/Makassar')`;
  const period = unit === "day" ? sql<string>`to_char(${local}, 'YYYY-MM-DD')` : sql<string>`to_char(${local}, 'YYYY-MM')`;
  return db
    .select({ period, locationId: sales.locationId, revenue: num(sql`sum(${sales.totalIdr})`) })
    .from(sales)
    .where(paidIn(ids, r))
    .groupBy(sql`1`, sales.locationId);
}

/** Money received by method, less refunds, on the day it moved. */
export async function paymentsByMethod(ids: string[], r: Pick<Range, "from" | "to">) {
  return db
    .select({ method: payments.method, amount: num(sql`sum(${payments.amountIdr})`), count: sql<number>`count(*) filter (where ${payments.amountIdr} > 0)`.mapWith(Number) })
    .from(payments)
    .innerJoin(sales, eq(sales.id, payments.saleId))
    .where(and(inArray(sales.locationId, ids), inArray(sales.status, ["paid", "refunded"]), gte(payments.paidAt, dayStart(r.from)), lt(payments.paidAt, dayStart(addDays(r.to, 1)))))
    .groupBy(payments.method)
    .orderBy(desc(sql`sum(${payments.amountIdr})`));
}

/**
 * Item amounts scaled so each sale's items add up to its subtotal less discount. A discount on the whole
 * check is therefore shared across its items, and commission is paid on what the client was charged.
 */
export async function itemBreakdown(ids: string[], r: Pick<Range, "from" | "to">) {
  const lines = db.$with("lines").as(
    db
      .select({
        name: saleItems.name,
        qty: saleItems.qty,
        staffId: saleItems.staffId,
        serviceId: saleItems.serviceId,
        productId: saleItems.productId,
        amount: sql<number>`${saleItems.totalIdr}::numeric * (${sales.subtotalIdr} - ${sales.discountIdr}) / nullif(sum(${saleItems.totalIdr}) over (partition by ${saleItems.saleId}), 0)`.as("amount"),
      })
      .from(saleItems)
      .innerJoin(sales, eq(sales.id, saleItems.saleId))
      .where(paidIn(ids, r)),
  );
  const [byItem, byStaff] = await Promise.all([
    db
      .with(lines)
      .select({
        key: sql<string>`coalesce(${lines.serviceId}::text, ${lines.productId}::text, ${lines.name})`,
        name: sql<string>`max(${lines.name})`,
        isProduct: sql<boolean>`bool_or(${lines.productId} is not null)`,
        qty: num(sql`sum(${lines.qty})`),
        amount: num(sql`round(sum(${lines.amount}))`),
      })
      .from(lines)
      .groupBy(sql`1`)
      .orderBy(desc(sql`5`)),
    db
      .with(lines)
      .select({
        id: staff.id,
        name: staff.name,
        pct: staff.commissionPct,
        qty: num(sql`sum(${lines.qty})`),
        amount: num(sql`round(sum(${lines.amount}))`),
        commission: num(sql`round(sum(${lines.amount} * ${staff.commissionPct} / 100.0) filter (where ${lines.productId} is null))`),
      })
      .from(lines)
      .innerJoin(staff, eq(staff.id, lines.staffId))
      .groupBy(staff.id, staff.name, staff.commissionPct),
  ]);
  return {
    byItem: byItem.sort((a, b) => b.amount - a.amount),
    byStaff: byStaff.sort((a, b) => b.amount - a.amount),
  };
}

export async function expensesIn(ids: string[], r: Pick<Range, "from" | "to">) {
  return db
    .select()
    .from(expenses)
    .where(and(inArray(expenses.locationId, ids), gte(expenses.spentOn, r.from), lte(expenses.spentOn, r.to)))
    .orderBy(desc(expenses.spentOn), desc(expenses.createdAt));
}

export async function bookingsBetween(ids: string[], from: string, toInclusive: string) {
  const rows = await db
    .select({ booking: bookings, customer: customers, staffName: staff.name })
    .from(bookings)
    .leftJoin(customers, eq(customers.id, bookings.customerId))
    .leftJoin(staff, eq(staff.id, bookings.staffId))
    .where(and(inArray(bookings.locationId, ids), gte(bookings.startsAt, dayStart(from)), lt(bookings.startsAt, dayStart(addDays(toInclusive, 1)))))
    .orderBy(asc(bookings.startsAt));
  const lines = rows.length
    ? await db
        .select({ bookingId: bookingServices.bookingId, name: services.name, priceIdr: bookingServices.priceIdr })
        .from(bookingServices)
        .innerJoin(services, eq(services.id, bookingServices.serviceId))
        .where(inArray(bookingServices.bookingId, rows.map((r) => r.booking.id)))
    : [];
  return rows.map((r) => {
    const own = lines.filter((l) => l.bookingId === r.booking.id);
    return { ...r.booking, customer: r.customer, staffName: r.staffName ?? "Unassigned", services: own, priceIdr: own.reduce((s, l) => s + l.priceIdr, 0) };
  });
}
export type BookingRow = Awaited<ReturnType<typeof bookingsBetween>>[number];

export async function activeStaff(ids: string[]) {
  return db.select().from(staff).where(and(inArray(staff.locationId, ids), eq(staff.active, true))).orderBy(asc(staff.name));
}

/** Total spent by each customer, for the customer list. */
export async function customerSpend(customerIds: string[], ids: string[]) {
  if (!customerIds.length) return [];
  return db
    .select({ customerId: sales.customerId, visits: sql<number>`count(*)`.mapWith(Number), spent: num(sql`sum(${sales.totalIdr})`), last: sql<string>`to_char(max(${sales.paidAt}) at time zone 'Asia/Makassar', 'YYYY-MM-DD')` })
    .from(sales)
    .where(and(inArray(sales.customerId, customerIds), inArray(sales.locationId, ids), eq(sales.status, "paid"), ne(sales.totalIdr, 0)))
    .groupBy(sales.customerId);
}
