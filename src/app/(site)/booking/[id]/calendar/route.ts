import { SITE } from "@/content/site";
import { loadBooking } from "../_load";

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const escape = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** The booking as an .ics file for any calendar app. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const data = await loadBooking((await params).id);
  if (!data) return new Response("Not found", { status: 404 });
  const { booking, location, items } = data;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mugiwara Hair Studio//Booking//EN",
    "BEGIN:VEVENT",
    `UID:${booking.id}`,
    `DTSTAMP:${stamp(booking.createdAt)}`,
    `DTSTART:${stamp(booking.startsAt)}`,
    `DTEND:${stamp(booking.endsAt)}`,
    `SUMMARY:${escape(`${SITE.name}: ${items.map((i) => i.name).join(", ")}`)}`,
    `LOCATION:${escape([location.name, location.address].filter(Boolean).join(", "))}`,
    `STATUS:${booking.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="mugiwara-booking.ics"' },
  });
}
