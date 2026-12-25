import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { jwtVerify, SignJWT } from "jose";
import { db } from "@/db";
import { users, type Role } from "@/db/schema";

const COOKIE = "mhs_session";
const MAX_AGE = 60 * 60 * 12; // one working day

export type Session = {
  userId: string;
  name: string;
  email: string;
  role: Role;
  /** Null means the user may work in every location. */
  locationId: string | null;
};

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET must be set to at least 32 random characters.");
  return new TextEncoder().encode(value);
}

/** The signed-in user, or null. Role, location and active flag are read from the database on every request. */
export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  let userId: string | undefined;
  try {
    userId = (await jwtVerify(token, secret(), { algorithms: ["HS256"] })).payload.sub;
  } catch {
    return null;
  }
  if (!userId) return null;
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user?.active) return null;
  return { userId: user.id, name: user.name, email: user.email, role: user.role, locationId: user.locationId };
});

/**
 * Call first in every admin/POS page, layout, server action and route handler.
 * Redirects to /login when signed out or when the role is not listed. With no roles, any signed-in user passes.
 */
export async function requireRole(...roles: Role[]): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (roles.length && !roles.includes(session.role)) redirect("/login?error=forbidden");
  return session;
}

/** Whether this user may read or change data of a location. Check it on every locationId that comes from the client. */
export const canAccessLocation = (session: Session, locationId: string) =>
  session.locationId === null || session.locationId === locationId;

export const homeFor = (role: Role) => (role === "cashier" ? "/pos" : "/admin");

export async function startSession(userId: string) {
  const token = await new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    // Real deployments are HTTPS; plain-HTTP local runs still need to sign in.
    secure: Boolean(process.env.VERCEL),
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}
