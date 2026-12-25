import "server-only";
import { cache } from "react";
import { and, asc, eq } from "drizzle-orm";
import { db, isDbConfigured } from "@/db";
import { services, staff, type Location, type Service } from "@/db/schema";
import { getAvailabilityRange, listLocations, WEB_LEAD_MIN } from "@/lib/booking";
import { CATEGORY_PHOTOS } from "@/content/photos";
import { addDays, toBusinessTime, todayStr, weekdayOf, type DateStr } from "@/lib/time";

export type PublicStaff = { id: string; name: string; bio: string | null; photoUrl: string | null; locationId: string };

/** What the public pages show. Only public staff fields leave the database. `ready` is false with no database yet. */
export const getSiteData = cache(
  async (): Promise<{ ready: boolean; locations: Location[]; services: Service[]; team: PublicStaff[] }> => {
    if (!isDbConfigured()) return { ready: false, locations: [], services: [], team: [] };
    const [locationRows, serviceRows, team] = await Promise.all([
      listLocations(),
      db.select().from(services).where(eq(services.active, true)).orderBy(asc(services.createdAt), asc(services.priceIdr)),
      db
        .select({
          id: staff.id,
          name: staff.name,
          bio: staff.bio,
          photoUrl: staff.photoUrl,
          locationId: staff.locationId,
        })
        .from(staff)
        .where(and(eq(staff.active, true)))
        .orderBy(asc(staff.name)),
    ]);
    return { ready: true, locations: locationRows, services: serviceRows, team };
  },
);

/** The first open slot in the next week for the shortest service, or null. */
export async function nextOpening(locationId: string, all: Service[]): Promise<{ date: DateStr; time: string } | null> {
  if (!all.length) return null;
  const shortest = all.reduce((a, b) => (b.durationMin < a.durationMin ? b : a));
  const from = todayStr();
  const { days } = await getAvailabilityRange({
    locationId,
    serviceIds: [shortest.id],
    from,
    to: addDays(from, 6),
    leadMin: WEB_LEAD_MIN,
  });
  const day = days.find((d) => d.slots.length);
  return day ? { date: day.date, time: day.slots[0].time } : null;
}

export function openToday(location: Location): string {
  const hours = location.openingHours[weekdayOf(todayStr())];
  if (!hours) return "Closed today";
  return toBusinessTime(new Date()) < hours.close ? `Open today ${hours.open} to ${hours.close}` : "Closed for today";
}

/** Items grouped by category, in the order set in src/content/photos.ts; unlisted categories come last. */
export const byCategory = <T extends { category: string }>(items: T[]): [string, T[]][] => {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  const order = Object.keys(CATEGORY_PHOTOS);
  const rank = (category: string) => (order.includes(category) ? order.indexOf(category) : order.length);
  return [...groups].sort(([a], [z]) => rank(a) - rank(z));
};
