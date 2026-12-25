import "server-only";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db, type DbOrTx } from "@/db";
import {
  bookings, bookingServices, customers, locations, payments, products, saleItems, sales, services, shifts, staff,
} from "@/db/schema";
import { computeTotals, MAX_IDR, tenderedReference } from "./calc";
import type { CheckInput, PaymentInput } from "./schemas";

/** A problem the cashier can read and act on. Anything else is an unexpected error. */
export class PosError extends Error {}

export type Actor = { userId: string; locationId: string; taxPct: number };
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Every write that moves money first locks its location row. That puts them in a queue per location,
 * so receipt numbers, shift totals and "is this check already paid" can't race each other.
 */
async function lockLocation(tx: Tx, locationId: string) {
  const [loc] = await tx
    .select({ id: locations.id })
    .from(locations)
    .where(eq(locations.id, locationId))
    .for("update");
  if (!loc) throw new PosError("This location no longer exists.");
  return loc;
}

async function openShiftFor(tx: Tx, locationId: string) {
  const [shift] = await tx
    .select()
    .from(shifts)
    .where(and(eq(shifts.locationId, locationId), isNull(shifts.closedAt)));
  return shift ?? null;
}

async function nextReceiptNo(tx: Tx, locationId: string) {
  const [row] = await tx
    .update(locations)
    .set({ nextReceiptSeq: sql`${locations.nextReceiptSeq} + 1` })
    .where(eq(locations.id, locationId))
    .returning({ prefix: locations.receiptPrefix, next: locations.nextReceiptSeq });
  return row.prefix + String(row.next - 1).padStart(5, "0");
}

async function writeCheck(tx: Tx, loc: { id: string }, actor: Actor, input: CheckInput) {
  const [existing] = await tx.select().from(sales).where(eq(sales.id, input.saleId)).limit(1);
  if (existing && existing.locationId !== loc.id) throw new PosError("This check belongs to the other location.");
  if (existing && existing.status !== "open") throw new PosError("This check is already closed. Start a new one.");

  if (input.customerId) {
    const [c] = await tx.select({ id: customers.id }).from(customers).where(eq(customers.id, input.customerId));
    if (!c) throw new PosError("That client no longer exists.");
  }

  // Prices agreed at booking time, or already on the saved check, win over today's price list.
  const agreed = new Map<string, number>();
  if (input.bookingId) {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, input.bookingId)).for("update");
    if (!b || b.locationId !== loc.id) throw new PosError("That booking was not found at this location.");
    if (b.status === "cancelled" || b.status === "no_show") throw new PosError("That booking was cancelled.");
    const [other] = await tx
      .select({ receiptNo: sales.receiptNo })
      .from(sales)
      .where(and(eq(sales.bookingId, b.id), ne(sales.id, input.saleId), inArray(sales.status, ["open", "paid"])))
      .limit(1);
    if (other) throw new PosError(`That booking already has check ${other.receiptNo}.`);
    const rows = await tx.select().from(bookingServices).where(eq(bookingServices.bookingId, b.id));
    for (const r of rows) agreed.set(`service:${r.serviceId}`, r.priceIdr);
  }
  if (existing) {
    const rows = await tx.select().from(saleItems).where(eq(saleItems.saleId, existing.id));
    for (const r of rows) {
      if (r.serviceId) agreed.set(`service:${r.serviceId}`, r.unitPriceIdr);
      if (r.productId) agreed.set(`product:${r.productId}`, r.unitPriceIdr);
    }
  }

  const ids = (kind: string) => input.lines.filter((l) => l.kind === kind).map((l) => l.refId);
  const serviceIds = ids("service");
  const productIds = ids("product");
  const staffIds = input.lines.flatMap((l) => (l.staffId ? [l.staffId] : []));
  const serviceRows = serviceIds.length
    ? await tx.select().from(services).where(inArray(services.id, serviceIds)) : [];
  const productRows = productIds.length
    ? await tx.select().from(products).where(inArray(products.id, productIds)) : [];
  const staffRows = staffIds.length
    ? await tx.select({ id: staff.id }).from(staff).where(and(inArray(staff.id, staffIds), eq(staff.locationId, loc.id))) : [];
  const catalog = new Map<string, { name: string; priceIdr: number; active: boolean }>();
  for (const s of serviceRows) catalog.set(`service:${s.id}`, s);
  for (const p of productRows) catalog.set(`product:${p.id}`, p);
  const staffOk = new Set(staffRows.map((s) => s.id));

  const lines = input.lines.map((l) => {
    const key = `${l.kind}:${l.refId}`;
    const item = catalog.get(key);
    if (!item || (!item.active && !agreed.has(key))) throw new PosError("An item on this check is no longer for sale. Remove it.");
    if (l.kind === "service" && !l.staffId) throw new PosError(`Choose who did the ${item.name}.`);
    if (l.staffId && !staffOk.has(l.staffId)) throw new PosError("A barber on this check does not work at this location.");
    return { ...l, name: item.name, unitPriceIdr: agreed.get(key) ?? item.priceIdr };
  });

  const totals = computeTotals({ lines, discount: input.discount, taxPct: actor.taxPct, tipIdr: input.tipIdr });
  if (totals.subtotalIdr > MAX_IDR || totals.totalIdr > MAX_IDR) throw new PosError("This check is too large.");
  if (totals.totalIdr !== input.expectedTotalIdr) {
    throw new PosError("A price changed since this screen was loaded. Reload the page and check the total.");
  }

  const values = { ...totals, bookingId: input.bookingId, customerId: input.customerId, cashierId: actor.userId };
  let receiptNo = existing?.receiptNo;
  if (existing) {
    await tx.update(sales).set(values).where(eq(sales.id, existing.id));
    await tx.delete(saleItems).where(eq(saleItems.saleId, existing.id));
  } else {
    receiptNo = await nextReceiptNo(tx, loc.id);
    await tx.insert(sales).values({ id: input.saleId, locationId: loc.id, receiptNo, status: "open", ...values });
  }
  await tx.insert(saleItems).values(
    lines.map((l) => ({
      saleId: input.saleId,
      serviceId: l.kind === "service" ? l.refId : null,
      productId: l.kind === "product" ? l.refId : null,
      staffId: l.staffId,
      name: l.name,
      qty: l.qty,
      unitPriceIdr: l.unitPriceIdr,
      discountIdr: 0,
      totalIdr: l.unitPriceIdr * l.qty,
    })),
  );
  return { saleId: input.saleId, receiptNo: receiptNo!, totalIdr: totals.totalIdr };
}

/** Saves a check without payment, so it can be printed as a bill or finished later. */
export async function saveCheck(actor: Actor, input: CheckInput) {
  return db.transaction(async (tx) => writeCheck(tx, await lockLocation(tx, actor.locationId), actor, input));
}

export async function payCheck(actor: Actor, input: CheckInput, pays: PaymentInput[]) {
  return db.transaction(async (tx) => {
    const loc = await lockLocation(tx, actor.locationId);

    // A second tap or a retry after a lost connection: the sale is already paid, so just show it.
    const [done] = await tx
      .select({ id: sales.id, receiptNo: sales.receiptNo, totalIdr: sales.totalIdr })
      .from(sales)
      .where(and(eq(sales.id, input.saleId), eq(sales.locationId, loc.id), eq(sales.status, "paid")));
    if (done) return { saleId: done.id, receiptNo: done.receiptNo, totalIdr: done.totalIdr };

    const shift = await openShiftFor(tx, loc.id);
    if (!shift) throw new PosError("Open the cash drawer first, then take the payment.");
    const check = await writeCheck(tx, loc, actor, input);

    const paid = pays.reduce((sum, p) => sum + p.amountIdr, 0);
    if (paid !== check.totalIdr) throw new PosError("The payments do not add up to the total.");
    for (const p of pays) {
      if (p.method === "cash" && p.tenderedIdr !== null && p.tenderedIdr < p.amountIdr) {
        throw new PosError("The cash received is less than the cash amount.");
      }
    }

    const now = new Date();
    if (pays.length) {
      await tx.insert(payments).values(
        pays.map((p) => ({
          saleId: check.saleId,
          method: p.method,
          amountIdr: p.amountIdr,
          reference: p.method === "cash" ? tenderedReference(p.tenderedIdr ?? p.amountIdr) : p.reference || null,
          shiftId: shift.id,
          paidAt: now,
        })),
      );
    }
    await tx.update(sales).set({ status: "paid", paidAt: now, shiftId: shift.id }).where(eq(sales.id, check.saleId));
    if (input.bookingId) {
      await tx.update(bookings).set({ status: "completed" }).where(eq(bookings.id, input.bookingId));
    }
    return check;
  });
}

export async function voidCheck(actor: Actor, saleId: string) {
  await db.transaction(async (tx) => {
    await lockLocation(tx, actor.locationId);
    const changed = await tx
      .update(sales)
      .set({ status: "void" })
      .where(and(eq(sales.id, saleId), eq(sales.locationId, actor.locationId), eq(sales.status, "open")))
      .returning({ id: sales.id });
    if (!changed.length) throw new PosError("Only an unpaid check can be cancelled.");
  });
}

/** Full refund. Payment rows are never edited: the money going back is recorded as negative rows. */
export async function refundSale(actor: Actor, saleId: string, how: "original" | "cash") {
  await db.transaction(async (tx) => {
    await lockLocation(tx, actor.locationId);
    const [sale] = await tx
      .select()
      .from(sales)
      .where(and(eq(sales.id, saleId), eq(sales.locationId, actor.locationId)));
    if (!sale || sale.status !== "paid") throw new PosError("Only a paid sale can be refunded.");
    const rows = await tx.select().from(payments).where(eq(payments.saleId, saleId));
    const byMethod = new Map<(typeof rows)[number]["method"], number>();
    for (const r of rows) {
      const m = how === "cash" ? "cash" : r.method;
      byMethod.set(m, (byMethod.get(m) ?? 0) + r.amountIdr);
    }
    if (!rows.length && sale.totalIdr > 0) {
      throw new PosError("This sale was imported without payment details, so it can't be refunded here.");
    }
    const shift = await openShiftFor(tx, actor.locationId);
    if (byMethod.get("cash") && !shift) {
      throw new PosError("Open the cash drawer first, because this refund takes cash out of it.");
    }
    const now = new Date();
    const back = [...byMethod].filter(([, amount]) => amount > 0);
    if (back.length) {
      await tx.insert(payments).values(
        back.map(([method, amount]) => ({
          saleId, shiftId: shift?.id ?? null, method, amountIdr: -amount, reference: `Refund ${sale.receiptNo}`, paidAt: now,
        })),
      );
    }
    await tx.update(sales).set({ status: "refunded" }).where(eq(sales.id, saleId));
  });
}

/** Cash taken during a shift, minus cash refunded during it. */
export async function shiftCash(on: DbOrTx, shiftId: string) {
  const [row] = await on
    .select({ total: sql<string>`coalesce(sum(${payments.amountIdr}), 0)` })
    .from(payments)
    .where(and(eq(payments.shiftId, shiftId), eq(payments.method, "cash")));
  return Number(row.total);
}

export async function openShift(actor: Actor, openingCashIdr: number) {
  await db.transaction(async (tx) => {
    await lockLocation(tx, actor.locationId);
    if (await openShiftFor(tx, actor.locationId)) throw new PosError("The cash drawer is already open.");
    await tx.insert(shifts).values({
      locationId: actor.locationId, openedBy: actor.userId, openedAt: new Date(), openingCashIdr,
    });
  });
}

export async function closeShift(actor: Actor, countedCashIdr: number) {
  return db.transaction(async (tx) => {
    await lockLocation(tx, actor.locationId);
    const shift = await openShiftFor(tx, actor.locationId);
    if (!shift) throw new PosError("The cash drawer is already closed.");
    const expectedCashIdr = shift.openingCashIdr + (await shiftCash(tx, shift.id));
    await tx
      .update(shifts)
      .set({ closedAt: new Date(), closedBy: actor.userId, countedCashIdr, expectedCashIdr })
      .where(eq(shifts.id, shift.id));
    return { expectedCashIdr, countedCashIdr };
  });
}
