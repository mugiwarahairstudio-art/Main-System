import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { services } from "@/db/schema";
import { adminContext } from "@/features/admin/access";
import { BookingForm } from "@/features/admin/booking-form";
import { isDayKey, today } from "@/features/admin/dates";
import { activeStaff } from "@/features/admin/queries";
import { PageHeader } from "@/features/admin/ui";

export default async function NewBooking({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const ctx = await adminContext();
  const { date } = await searchParams;
  const places = ctx.allowed.filter((l) => l.active);
  const [menu, team] = await Promise.all([
    db.select({ id: services.id, name: services.name, category: services.category, durationMin: services.durationMin, priceIdr: services.priceIdr }).from(services).where(eq(services.active, true)).orderBy(asc(services.category), asc(services.name)),
    activeStaff(places.map((l) => l.id)),
  ]);
  return (
    <>
      <PageHeader title="New booking" sub="For clients who phone, message or walk in." />
      <BookingForm locations={places.map((l) => ({ id: l.id, name: l.name }))} services={menu} staff={team.map((s) => ({ id: s.id, name: s.name, locationId: s.locationId }))}
        initial={{ locationId: places.some((l) => l.id === ctx.selected?.id) ? ctx.selected!.id : (places[0]?.id ?? ""), date: isDayKey(date) ? date : today() }} />
    </>
  );
}
