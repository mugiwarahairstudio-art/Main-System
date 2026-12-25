"use server";

import { redirect } from "next/navigation";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { db, pgErrorCode } from "@/db";
import { locations, tills, users } from "@/db/schema";
import {
  canAccessLocation, endCodeSession, endSession, getTill, homeFor, rememberTill, requireRole, startCodeSession, startSession,
} from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { clientIp, forgetHit, rateLimit } from "@/lib/rate-limit";
import { hashStaffCode, isStaffCode } from "@/lib/staff-code";
import { rememberLocation } from "@/features/pos/context";

const input = z.object({
  email: z.string().trim().toLowerCase().max(200).optional(),
  password: z.string().min(1).max(500),
  next: z.string().optional(),
});

export type LoginState = { error?: string; email?: string };

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter your password." };
  const { email, password, next } = parsed.data;

  // On an approved till the password is enough, because only a few people have one. Elsewhere the email is needed too.
  const till = email ? null : await getTill();
  if (!email && !till) return { error: "Enter your email and password." };

  const [ipOk, whoOk] = await Promise.all([
    rateLimit(`login:ip:${await clientIp()}`, 30, 900),
    rateLimit(email ? `login:email:${email}` : `login:till:${till!.id}`, 10, 900),
  ]);
  if (!ipOk || !whoOk) return { error: "Too many attempts. Wait 15 minutes and try again.", email };

  const candidates = await db
    .select()
    .from(users)
    .where(
      email
        ? eq(users.email, email)
        : and(inArray(users.role, ["owner", "manager"]), eq(users.active, true), isNotNull(users.passwordHash)),
    );
  // Do the same amount of work for unknown emails, so timing does not reveal who has an account.
  if (!candidates.some((u) => u.passwordHash)) await hashPassword(password);
  const checks = await Promise.all(
    candidates.map(async (u) => u.passwordHash !== null && (await verifyPassword(password, u.passwordHash)) && u.active),
  );
  const matches = candidates.filter((_, i) => checks[i]);
  if (!matches.length) return { error: email ? "Email or password is incorrect." : "That password is not correct.", email };
  // Two people chose the same password, so it does not say who this is.
  if (matches.length > 1) return { error: "Sign in with your email as well." };

  const [user] = matches;
  await startSession(user.id);
  redirect(next === "till" && user.role !== "cashier" ? "/login/till" : homeFor(user.role));
}

export type CodeResult = { error: string };

/** Signs staff in to the POS. Works only on an approved till, so codes can't be guessed from anywhere else. */
export async function loginWithCode(code: string): Promise<CodeResult> {
  const till = await getTill();
  if (!till) redirect("/login/code");
  if (typeof code !== "string" || !isStaffCode(code)) return { error: "Enter your 4-digit code." };

  const short = `code:short:${till.id}`;
  const day = `code:day:${till.id}`;
  const [shortOk, dayOk] = await Promise.all([rateLimit(short, 5, 300), rateLimit(day, 40, 86_400)]);
  if (!dayOk) return { error: "Too many wrong codes today. Ask the owner to approve this device again." };
  if (!shortOk) return { error: "Too many wrong codes. Wait 5 minutes and try again." };

  const codeHash = hashStaffCode(code);
  const [user] = await db.select().from(users).where(and(eq(users.codeHash, codeHash), eq(users.active, true)));
  if (!user) return { error: "That code is not right." };

  await Promise.all([forgetHit(short), forgetHit(day)]);
  await endSession();
  await startCodeSession({ id: user.id, codeHash }, till.id);
  redirect("/pos");
}

const tillInput = z.object({ name: z.string().trim().min(1).max(60), locationId: z.uuid(), code: z.string().trim().refine(isStaffCode).optional() });

/** Approves the device in front of the owner or manager, then opens the POS with their code and closes the dashboard. */
export async function approveTill(_prev: LoginState, form: FormData): Promise<LoginState> {
  const session = await requireRole("owner", "manager");
  const parsed = tillInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Fill in every field. The code must be 4 digits." };
  const { name, locationId, code } = parsed.data;
  const [location] = await db.select({ id: locations.id }).from(locations).where(eq(locations.id, locationId));
  if (!location || !canAccessLocation(session, locationId)) return { error: "Choose one of your locations." };

  const [me] = await db.select({ codeHash: users.codeHash }).from(users).where(eq(users.id, session.userId));
  let codeHash = me?.codeHash;
  if (!codeHash) {
    if (!code) return { error: "Choose a 4-digit code." };
    codeHash = hashStaffCode(code);
    try {
      await db.update(users).set({ codeHash }).where(eq(users.id, session.userId));
    } catch (e) {
      if (pgErrorCode(e) !== "23505") throw e;
      return { error: "That code can't be used. Choose a different one." };
    }
  }

  const old = await getTill();
  const [till] = await db.insert(tills).values({ name, locationId, approvedBy: session.userId }).returning({ id: tills.id });
  if (old) await db.delete(tills).where(eq(tills.id, old.id));
  await rememberTill(till.id);
  await rememberLocation(locationId);
  await startCodeSession({ id: session.userId, codeHash }, till.id);
  await endSession();
  redirect("/pos");
}

/** Leaves the dashboard. */
export async function logout() {
  await endSession();
  redirect((await getTill()) ? "/pos" : "/login");
}

/** Leaves the POS, ready for the next person's code. */
export async function leavePos() {
  await endCodeSession();
  await endSession();
  redirect("/login/code");
}
