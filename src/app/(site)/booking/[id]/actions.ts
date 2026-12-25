"use server";

import { and, eq, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { bookings } from "@/db/schema";

/** Visitors can cancel a confirmed booking until it starts. */
export async function cancelBooking(id: string) {
  if (!z.uuid().safeParse(id).success) return;
  await db
    .update(bookings)
    .set({ status: "cancelled" })
    .where(and(eq(bookings.id, id), eq(bookings.status, "confirmed"), gt(bookings.startsAt, new Date())));
  revalidatePath(`/booking/${id}`);
}
