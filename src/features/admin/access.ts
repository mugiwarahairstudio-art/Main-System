import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { locations } from "@/db/schema";
import { canAccessLocation, requireRole } from "@/lib/auth";
import { UserError } from "./forms";

export const LOCATION_COOKIE = "admin_location";

/**
 * Who is asking, and which locations they may see. A login tied to a location sees only that one.
 */
export const adminContext = cache(async () => {
  const session = await requireRole("owner", "manager");
  const all = await db.select().from(locations).orderBy(asc(locations.createdAt), asc(locations.slug));
  const isOwner = session.role === "owner";
  const allowed = all.filter((l) => canAccessLocation(session, l.id));
  const picked = (await cookies()).get(LOCATION_COOKIE)?.value;
  const selected = allowed.find((l) => l.id === picked) ?? (allowed.length === 1 ? allowed[0] : null);
  return { session, isOwner, all, allowed, selected, ids: selected ? [selected.id] : allowed.map((l) => l.id) };
});

/** For owner-only pages and actions. */
export async function ownerContext() {
  await requireRole("owner");
  return adminContext();
}

/** Every write names its location, and that location must be one the person may manage. */
export function checkLocation(ctx: Awaited<ReturnType<typeof adminContext>>, id: string) {
  if (!ctx.allowed.some((l) => l.id === id)) throw new UserError("You cannot manage that location.");
  return id;
}
