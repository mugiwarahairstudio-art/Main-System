import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, MapPin } from "lucide-react";
import { Button, buttonClass } from "@/components/ui";
import type { BookingStatus } from "@/db/schema";
import { formatIDR } from "@/lib/money";
import { formatLongDate, formatTime } from "@/lib/time";
import { cancelBooking } from "./actions";
import { loadBooking } from "./_load";

export const metadata: Metadata = { title: "Your booking", robots: { index: false, follow: false }, referrer: "no-referrer" };

const HEADLINES: Record<BookingStatus, string> = {
  confirmed: "You’re booked",
  checked_in: "You’re checked in",
  completed: "Thanks for coming",
  cancelled: "Booking cancelled",
  no_show: "We missed you",
};

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const data = await loadBooking((await params).id);
  if (!data) notFound();
  const { booking, location, stylist, customer, items } = data;
  const upcoming = booking.status === "confirmed" && booking.startsAt > new Date();
  const mapsUrl = location.mapsUrl?.startsWith("https://") ? location.mapsUrl : null;

  return (
    <div className="mx-auto max-w-2xl px-5 pt-12 sm:px-10 lg:pt-16">
      <h1 className="font-display text-5xl sm:text-7xl">{HEADLINES[booking.status]}</h1>
      {upcoming && (
        <p className="mt-4 text-lg text-ink-soft">
          See you then, {customer}. Save this page: it is where you cancel, and no confirmation message is sent.
        </p>
      )}

      <div className="mt-8 rounded-xl bg-ink p-6 text-white sm:p-8">
        <p className={booking.status === "cancelled" ? "line-through opacity-70" : undefined}>
          <span className="font-display block text-5xl text-straw">{formatTime(booking.startsAt)}</span>
          <span className="mt-2 block text-xl font-semibold">{formatLongDate(booking.startsAt)}</span>
        </p>
        <p className="mt-1 text-white/75">
          Until {formatTime(booking.endsAt)}, Ubud time, with {stylist}
        </p>
        <p className="mt-6 border-t border-white/20 pt-6 font-semibold">{location.name}</p>
        <p className="text-white/75">{location.address ?? "Address coming soon"}</p>
        <ul className="mt-6 space-y-2 border-t border-white/20 pt-6">
          {items.map((item, i) => (
            <li key={i} className="flex justify-between gap-4">
              <span>{item.name}</span>
              <span className="tabular-nums">{formatIDR(item.priceIdr)}</span>
            </li>
          ))}
          <li className="flex justify-between gap-4 pt-2 text-lg font-bold">
            <span>Pay at the studio</span>
            <span className="tabular-nums">{formatIDR(items.reduce((sum, i) => sum + i.priceIdr, 0))}</span>
          </li>
        </ul>
      </div>

      {upcoming ? (
        <>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={`/booking/${booking.id}/calendar`} className={buttonClass("primary")}>
              <CalendarPlus aria-hidden className="size-5" /> Add to calendar
            </a>
            {mapsUrl && (
              <a href={mapsUrl} className={buttonClass("outline")}>
                <MapPin aria-hidden className="size-5" /> Directions
              </a>
            )}
          </div>
          <details className="mt-10 border-t border-line pt-6">
            <summary className="font-semibold">Cancel this booking</summary>
            <p className="mt-3 mb-4 text-ink-soft">Your time opens up for someone else. To move it, cancel and book a new time.</p>
            <form action={cancelBooking.bind(null, booking.id)}>
              <Button type="submit" variant="danger">
                Cancel booking
              </Button>
            </form>
          </details>
        </>
      ) : (
        <Link href={`/book?studio=${location.slug}`} className={buttonClass("primary", "lg", "mt-8")}>
          Book again
        </Link>
      )}
    </div>
  );
}
