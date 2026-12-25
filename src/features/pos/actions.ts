"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { normalizePhone } from "@/lib/booking";
import { getSetting } from "@/lib/settings";
import * as core from "./checkout";
import { getPosContext, rememberLocation } from "./context";
import { findClients, loadBooking, loadCheck, type Client, type LoadedCheck } from "./queries";
import { cashAmount, checkInput, customerInput, paymentsInput, refundMethod, type CheckInput, type PaymentInput } from "./schemas";

export type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

const uuid = z.uuid();

/** Checks the login and location, runs the work, and turns expected problems into a readable message. */
async function run<T>(work: (actor: core.Actor, ctx: Awaited<ReturnType<typeof getPosContext>>) => Promise<T>): Promise<Result<T>> {
  // Outside the try: requireRole signals a missing login by throwing a redirect.
  const ctx = await getPosContext();
  if (!ctx.location) return { ok: false, error: "Choose a location first." };
  try {
    const data = await work({ userId: ctx.user.id, locationId: ctx.location.id, taxPct: await getSetting("taxRatePct") }, ctx);
    return { ok: true, data };
  } catch (e) {
    if (e instanceof core.PosError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Check the details and try again." };
    console.error("[pos]", e);
    return { ok: false, error: "Something went wrong and nothing was saved. Try again." };
  }
}

export async function chooseLocationAction(id: string): Promise<Result> {
  const ctx = await getPosContext();
  if (!ctx.choices.some((c) => c.id === id)) return { ok: false, error: "You can't open that location." };
  await rememberLocation(id);
  refresh();
  return { ok: true, data: null };
}

export async function saveCheckAction(input: CheckInput) {
  const res = await run((actor) => core.saveCheck(actor, checkInput.parse(input)));
  if (res.ok) refresh();
  return res;
}

export async function payCheckAction(input: CheckInput, pays: PaymentInput[]) {
  const res = await run((actor) => core.payCheck(actor, checkInput.parse(input), paymentsInput.parse(pays)));
  if (res.ok) refresh();
  return res;
}

export async function voidCheckAction(saleId: string): Promise<Result<void>> {
  const res = await run((actor) => core.voidCheck(actor, uuid.parse(saleId)));
  if (res.ok) refresh();
  return res;
}

export async function refundSaleAction(saleId: string, how: "original" | "cash"): Promise<Result<void>> {
  const res = await run((actor, ctx) => {
    if (!ctx.canRefund) throw new core.PosError("Ask the owner or a manager to refund this sale.");
    return core.refundSale(actor, uuid.parse(saleId), refundMethod.parse(how));
  });
  if (res.ok) refresh();
  return res;
}

export async function openShiftAction(openingCashIdr: number): Promise<Result<void>> {
  const res = await run((actor) => core.openShift(actor, cashAmount.parse(openingCashIdr)));
  if (res.ok) refresh();
  return res;
}

export async function closeShiftAction(countedCashIdr: number) {
  const res = await run((actor) => core.closeShift(actor, cashAmount.parse(countedCashIdr)));
  if (res.ok) refresh();
  return res;
}

export async function findClientsAction(term: string): Promise<Result<Client[]>> {
  return run(async () => {
    const t = z.string().trim().max(120).parse(term);
    return t.length < 2 ? [] : findClients(t);
  });
}

export async function addClientAction(input: z.input<typeof customerInput>): Promise<Result<Client>> {
  return run(async () => {
    const c = customerInput.parse(input);
    const [row] = await db
      .insert(customers)
      .values({ name: c.name, phone: normalizePhone(c.phone ?? "") || null, email: c.email?.toLowerCase() || null })
      .returning({ id: customers.id, name: customers.name, phone: customers.phone });
    return row;
  });
}

export async function loadCheckAction(from: "check" | "booking", id: string): Promise<Result<LoadedCheck>> {
  return run(async (actor) => {
    const load = from === "check" ? loadCheck : loadBooking;
    const found = await load(actor.locationId, uuid.parse(id));
    if (!found) throw new core.PosError("That one is already closed. Reload to see the latest list.");
    return found;
  });
}
