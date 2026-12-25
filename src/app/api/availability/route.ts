import { z } from "zod";
import { isDbConfigured } from "@/db";
import { getAvailabilityRange, WEB_HORIZON_DAYS, WEB_LEAD_MIN } from "@/lib/booking";
import { addDays, isDateStr, todayStr } from "@/lib/time";

const day = z.string().refine(isDateStr);
const query = z.object({
  location: z.uuid(),
  services: z.string().transform((s) => s.split(",")).pipe(z.array(z.uuid()).min(1).max(8)),
  staff: z.uuid().optional(),
  from: day,
  to: day,
});

/** Public open times for the booking calendar, up to one month per request. */
export async function GET(request: Request) {
  if (!isDbConfigured()) return Response.json({ error: "Booking is not open yet." }, { status: 503 });
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  const { location, services, staff } = parsed.data;

  const today = todayStr();
  const max = (a: string, b: string) => (a > b ? a : b);
  const min = (a: string, b: string) => (a < b ? a : b);
  const from = max(parsed.data.from, today);
  const to = min(min(parsed.data.to, addDays(from, 31)), addDays(today, WEB_HORIZON_DAYS));

  const { days } = await getAvailabilityRange({
    locationId: location,
    serviceIds: services,
    staffId: staff,
    from,
    to,
    leadMin: WEB_LEAD_MIN,
  });
  return Response.json(
    { days: days.map((d) => ({ date: d.date, slots: d.slots.map(({ startsAt, time }) => ({ startsAt, time })) })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
