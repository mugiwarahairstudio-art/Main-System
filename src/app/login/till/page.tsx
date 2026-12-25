import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { canAccessLocation, requireRole } from "@/lib/auth";
import { listLocations } from "@/lib/booking";
import { LoginFrame } from "../frame";
import { TillForm } from "../login-form";

export const metadata: Metadata = { title: "Approve this device", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function TillPage() {
  const session = await requireRole("owner", "manager");
  const locations = (await listLocations()).filter((l) => canAccessLocation(session, l.id));
  const [me] = await db.select({ codeHash: users.codeHash }).from(users).where(eq(users.id, session.userId));
  return (
    <LoginFrame title="Set up this device">
      <p className="-mt-3 mb-6 text-center text-ink-soft">Do this only on a device that stays in the studio.</p>
      <TillForm needsCode={!me?.codeHash} locations={locations.map((l) => ({ id: l.id, name: l.name }))} />
    </LoginFrame>
  );
}
