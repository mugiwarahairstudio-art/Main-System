import type { Metadata } from "next";
import { canAccessLocation, requireRole } from "@/lib/auth";
import { listLocations } from "@/lib/booking";
import { LoginFrame } from "../frame";
import { TillForm } from "../login-form";

export const metadata: Metadata = { title: "Approve this device", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function TillPage() {
  const session = await requireRole("owner", "manager");
  const locations = (await listLocations()).filter((l) => canAccessLocation(session, l.id));
  return (
    <LoginFrame title="Approve this device">
      <p className="-mt-3 mb-6 text-center text-ink-soft">Only approve a device that stays in the studio. You will be signed out here, and staff can then use their codes.</p>
      <TillForm locations={locations.map((l) => ({ id: l.id, name: l.name }))} />
    </LoginFrame>
  );
}
