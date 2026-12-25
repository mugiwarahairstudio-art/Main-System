import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { canAccessLocation, requireRole } from "@/lib/auth";
import { listLocations } from "@/lib/booking";

const LOCATION_COOKIE = "pos_location";

/**
 * Who is at the till and at which location. A login tied to a location always works there.
 * Anyone allowed at every location picks one, and the choice is remembered on this device.
 */
export const getPosContext = cache(async () => {
  const session = await requireRole("owner", "manager", "cashier");
  const choices = (await listLocations()).filter((l) => canAccessLocation(session, l.id));
  const remembered = (await cookies()).get(LOCATION_COOKIE)?.value;
  const location = choices.length === 1 ? choices[0] : (choices.find((l) => l.id === remembered) ?? null);
  return {
    user: { id: session.userId, name: session.name, role: session.role },
    canRefund: session.role === "owner" || session.role === "manager",
    location,
    choices: choices.map((l) => ({ id: l.id, name: l.name })),
  };
});

export async function rememberLocation(id: string) {
  (await cookies()).set(LOCATION_COOKIE, id, {
    httpOnly: true, sameSite: "lax", secure: Boolean(process.env.VERCEL), path: "/", maxAge: 60 * 60 * 24 * 365,
  });
}
