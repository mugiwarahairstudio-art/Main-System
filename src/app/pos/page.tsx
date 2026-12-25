import { Suspense } from "react";
import { Register } from "@/features/pos/components/register";
import { getPosContext } from "@/features/pos/context";
import { getBarbers, getCatalog, getOpenChecks, getOpenShift, getTodaysBookings } from "@/features/pos/queries";
import { getSettings } from "@/lib/settings";

export default function RegisterPage() {
  return <Suspense fallback={<p className="p-6 text-ink-soft">Loading…</p>}><Content /></Suspense>;
}

async function Content() {
  const { location } = await getPosContext();
  if (!location) return null;
  const [catalog, barbers, shift, bookings, openChecks, settings] = await Promise.all([
    getCatalog(), getBarbers(location.id), getOpenShift(location.id), getTodaysBookings(location.id), getOpenChecks(location.id),
    getSettings(),
  ]);
  return <Register catalog={catalog} barbers={barbers} taxPct={settings.taxRatePct} taxLabel={settings.taxLabel} drawerOpen={!!shift} bookings={bookings} openChecks={openChecks} />;
}
