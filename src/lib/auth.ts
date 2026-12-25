import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { jwtVerify, SignJWT, type JWTPayload } from "jose";
import { db } from "@/db";
import { tills, users, type Role } from "@/db/schema";
import { CODE_COOKIE, PASSWORD_COOKIE, TILL_COOKIE } from "./cookies";

const HOUR = 60 * 60;
const WORKING_DAY = 12 * HOUR;
const YEAR = 365 * 24 * HOUR;

/**
 * Each cookie's token names its own audience, so one can never be passed off as another:
 * a token from a 4-digit code is refused where a password is required.
 */
type Audience = "password" | "code" | "till";

export type Session = {
  userId: string;
  name: string;
  /** Null for staff who only have a code. */
  email: string | null;
  role: Role;
  /** Null means the user may work in every location. */
  locationId: string | null;
};

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET must be set to at least 32 random characters.");
  return new TextEncoder().encode(value);
}

async function sign(audience: Audience, subject: string, seconds: number, claims: Record<string, string> = {}) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(audience)
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime(`${seconds}s`)
    .sign(secret());
}

async function read(cookie: string, audience: Audience) {
  const token = (await cookies()).get(cookie)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"], audience });
    return payload.sub ? (payload as JWTPayload & { sub: string }) : null;
  } catch {
    return null;
  }
}

async function setCookie(name: string, value: string, maxAge: number) {
  (await cookies()).set(name, value, {
    httpOnly: true,
    // Real deployments are HTTPS; plain-HTTP local runs still need to sign in.
    secure: Boolean(process.env.VERCEL),
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

const toSession = (u: typeof users.$inferSelect): Session => ({
  userId: u.id, name: u.name, email: u.email, role: u.role, locationId: u.locationId,
});

/**
 * The person signed in with email and password, or null. A staff code never counts here.
 * Role, location and active flag are read from the database on every request.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const token = await read(PASSWORD_COOKIE, "password");
  if (!token) return null;
  const [user] = await db.select().from(users).where(eq(users.id, token.sub));
  return user?.active ? toSession(user) : null;
});

/** The approved till this browser is, or null. */
export const getTill = cache(async () => {
  const token = await read(TILL_COOKIE, "till");
  if (!token) return null;
  const [till] = await db.select().from(tills).where(eq(tills.id, token.sub));
  return till ?? null;
});

/**
 * Who is at the till: whoever typed a staff code, otherwise whoever is signed in with a password.
 * A code session ends when the till is removed, the code is changed or the person is blocked.
 */
export const getPosSession = cache(async (): Promise<Session | null> => {
  const token = await read(CODE_COOKIE, "code");
  if (token) {
    const till = await getTill();
    if (till && till.id === token.till) {
      const [user] = await db.select().from(users).where(eq(users.id, token.sub));
      if (user?.active && user.codeHash?.slice(0, 12) === token.v) return toSession(user);
    }
  }
  return getSession();
});

/**
 * Call first in every admin page, layout, server action and route handler.
 * Redirects to /login without a password sign-in, or when the role is not listed. With no roles, any such user passes.
 */
export async function requireRole(...roles: Role[]): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (roles.length && !roles.includes(session.role)) redirect("/login?error=forbidden");
  return session;
}

/** Call first in every POS page, layout and server action. */
export async function requirePos(): Promise<Session> {
  return (await getPosSession()) ?? redirect("/login/code");
}

/** Whether this user may read or change data of a location. Check it on every locationId that comes from the client. */
export const canAccessLocation = (session: Session, locationId: string) =>
  session.locationId === null || session.locationId === locationId;

export const homeFor = (role: Role) => (role === "cashier" ? "/pos" : "/admin");

/** A dashboard opened on a shared till closes after an hour; elsewhere it lasts a working day. */
export async function startSession(userId: string) {
  const seconds = (await getTill()) ? HOUR : WORKING_DAY;
  await setCookie(PASSWORD_COOKIE, await sign("password", userId, seconds), seconds);
}

export async function startCodeSession(user: { id: string; codeHash: string }, tillId: string) {
  const token = await sign("code", user.id, WORKING_DAY, { till: tillId, v: user.codeHash.slice(0, 12) });
  await setCookie(CODE_COOKIE, token, WORKING_DAY);
}

/** The caller must have checked that an owner or manager is approving this device. */
export async function rememberTill(tillId: string) {
  await setCookie(TILL_COOKIE, await sign("till", tillId, YEAR), YEAR);
}

export async function endSession() {
  (await cookies()).delete(PASSWORD_COOKIE);
}

export async function endCodeSession() {
  (await cookies()).delete(CODE_COOKIE);
}
