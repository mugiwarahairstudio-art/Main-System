"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isDbConfigured } from "@/db";
import { createBooking } from "@/lib/booking";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const input = z.object({
  locationId: z.uuid(),
  serviceIds: z.array(z.uuid()).min(1).max(8),
  staffId: z.uuid().nullable(),
  startsAt: z.iso.datetime(),
  name: z.string().trim().min(2, "Enter your name.").max(120),
  phone: z.string().trim().regex(/^\+?[\d\s().-]{8,30}$/, "Enter a phone number with its country code, such as +62 812 3456 7890."),
  email: z.union([z.literal(""), z.email("Check your email address, or leave it empty.")]),
  notes: z.string().trim().max(500, "Keep the note under 500 characters."),
  /** Hidden from people; only bots fill it in. */
  website: z.string().max(0),
});
export type BookOnlineInput = z.input<typeof input>;
export type BookOnlineError = { message: string; field?: string; slotGone?: boolean };

/** Books a slot from the public site. Goes to the confirmation page, or returns what to fix. */
export async function bookOnline(raw: BookOnlineInput): Promise<BookOnlineError> {
  if (!isDbConfigured()) return { message: "Online booking is not open yet." };
  const parsed = input.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = String(issue.path[0]);
    return ["name", "phone", "email", "notes"].includes(field)
      ? { message: issue.message, field }
      : { message: "Something in this booking is not right. Reload the page and try again." };
  }
  if (!(await rateLimit(`book:ip:${await clientIp()}`, 10, 3600)))
    return { message: "Too many bookings from this connection. Try again in an hour, or contact the studio." };

  const { name, phone, email, website: _trap, ...rest } = parsed.data;
  void _trap;
  const result = await createBooking({ ...rest, customer: { name, phone, email }, source: "web" });
  if (!result.ok) return { message: result.message, slotGone: result.error !== "invalid" };
  redirect(`/booking/${result.booking.id}`);
}
