import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, isDbConfigured } from "@/db";
import { bookings, bookingServices, customers, locations, services, staff } from "@/db/schema";

/** A booking by its unguessable id, which is the visitor's key to it. */
export const loadBooking = cache(async (id: string) => {
  if (!isDbConfigured() || !z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select({ booking: bookings, location: locations, stylist: staff.name, customer: customers.name })
    .from(bookings)
    .innerJoin(locations, eq(locations.id, bookings.locationId))
    .innerJoin(staff, eq(staff.id, bookings.staffId))
    .innerJoin(customers, eq(customers.id, bookings.customerId))
    .where(eq(bookings.id, id));
  if (!row) return null;
  const items = await db
    .select({ name: services.name, priceIdr: bookingServices.priceIdr })
    .from(bookingServices)
    .innerJoin(services, eq(services.id, bookingServices.serviceId))
    .where(eq(bookingServices.bookingId, id));
  return { ...row, items };
});
