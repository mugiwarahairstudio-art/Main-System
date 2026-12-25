import type { Metadata } from "next";
import { EmptyState } from "@/components/ui";
import { WEB_HORIZON_DAYS } from "@/lib/booking";
import { addDays, todayStr } from "@/lib/time";
import { byCategory, getSiteData } from "../_data";
import { BookingFlow } from "./booking-flow";

export const metadata: Metadata = {
  title: "Book",
  description: "Choose a studio in Ubud, a service and a time.",
};

export default async function BookPage({ searchParams }: { searchParams: Promise<{ studio?: string; service?: string }> }) {
  const [{ studio, service }, { locations, services, team }] = await Promise.all([searchParams, getSiteData()]);
  const today = todayStr();
  return (
    <div className="mx-auto max-w-[84rem] px-5 pt-10 sm:px-10 lg:pt-14">
      <h1 className="font-display mb-12 text-5xl sm:text-7xl">Book your visit</h1>
      {locations.length && services.length ? (
        <BookingFlow
          // A new link (another studio or service) starts a fresh booking.
          key={`${studio}|${service}`}
          locations={locations.map(({ id, slug, name, address }) => ({ id, slug, name, address }))}
          services={byCategory(services).flatMap(([, items]) => items).map(({ id, name, description, category, durationMin, priceIdr }) => ({
            id,
            name,
            description,
            category,
            durationMin,
            priceIdr,
          }))}
          team={team.map(({ id, name, locationId }) => ({ id, name, locationId }))}
          today={today}
          lastDay={addDays(today, WEB_HORIZON_DAYS)}
          initialLocationId={locations.find((l) => l.slug === studio)?.id ?? null}
          initialServiceId={services.find((s) => s.id === service)?.id ?? null}
        />
      ) : (
        <EmptyState title="Online booking opens soon">Please check back shortly.</EmptyState>
      )}
    </div>
  );
}
