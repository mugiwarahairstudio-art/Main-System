"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { endSession, homeFor, startSession } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const input = z.object({
  email: z.string().trim().toLowerCase().min(1).max(200),
  password: z.string().min(1).max(500),
});

export type LoginState = { error?: string; email?: string };

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter your email and password." };
  const { email, password } = parsed.data;

  const [ipOk, emailOk] = await Promise.all([
    rateLimit(`login:ip:${await clientIp()}`, 30, 900),
    rateLimit(`login:email:${email}`, 10, 900),
  ]);
  if (!ipOk || !emailOk) return { error: "Too many attempts. Wait 15 minutes and try again.", email };

  const [user] = await db.select().from(users).where(eq(users.email, email));
  // Do the same amount of work for unknown emails, so timing does not reveal who has an account.
  const ok = user ? await verifyPassword(password, user.passwordHash) : (await hashPassword(password), false);
  if (!user || !ok || !user.active) return { error: "Email or password is incorrect.", email };

  await startSession(user.id);
  redirect(homeFor(user.role));
}

export async function logout() {
  await endSession();
  redirect("/login");
}
