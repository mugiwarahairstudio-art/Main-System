import { hashPassword, MIN_PASSWORD_LENGTH } from "../lib/password";
import { db } from "./index";
import { locations, products, services, staff, users, type WeekHours } from "./schema";

/**
 * Starter data so a fresh database is usable. Everything here is a PLACEHOLDER until the owner replaces it in
 * the admin dashboard. Runs on every deploy and only fills tables that are empty, so it never overwrites edits.
 */
const everyDay = (open: string, close: string): WeekHours =>
  Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, { open, close }]));

const PLACEHOLDER_SERVICES = [
  ["Haircut", "Consultation, wash, cut and finish.", "Cut", 60, 250000],
  ["Clipper cut", "One or two guard lengths, clean edges.", "Cut", 30, 150000],
  ["Fringe trim", "A quick tidy between cuts.", "Cut", 30, 100000],
  ["Beard trim and shape", "Trim, line-up and hot towel.", "Beard", 30, 120000],
  ["Hot towel shave", "Straight razor shave.", "Beard", 30, 150000],
  ["Root colour", "Regrowth colour, wash and dry.", "Colour", 90, 600000],
  ["Highlights", "Partial highlights, toner and dry.", "Colour", 150, 1200000],
  ["Wash and blow-dry", "Wash, scalp massage and blow-dry.", "Care", 60, 200000],
  ["Hair treatment", "Deep conditioning after sun and salt water.", "Care", 60, 350000],
] as const;

export async function seed() {
  if (!(await db.select().from(locations).limit(1)).length) {
    const rows = await db
      .insert(locations)
      .values(
        [1, 2].map((n) => ({
          slug: `studio-${n}`,
          name: `Ubud Studio ${n}`,
          address: null,
          phone: null,
          mapsUrl: null,
          openingHours: everyDay("10:00", "20:00"),
          receiptPrefix: `U${n}-`,
        })),
      )
      .returning();
    await db.insert(staff).values(
      rows.flatMap((loc, i) => ["A", "B"].map((x) => ({ name: `Stylist ${i + 1}${x}`, locationId: loc.id }))),
    );
    console.log("Seeded 2 placeholder locations and 4 placeholder stylists.");
  }
  if (!(await db.select().from(services).limit(1)).length) {
    await db.insert(services).values(
      PLACEHOLDER_SERVICES.map(([name, description, category, durationMin, priceIdr]) => ({
        name,
        description,
        category,
        durationMin,
        priceIdr,
      })),
    );
    console.log("Seeded placeholder services.");
  }
  if (!(await db.select().from(products).limit(1)).length) {
    await db.insert(products).values([{ name: "Sample pomade", sku: "SAMPLE-1", priceIdr: 180000 }]);
  }
  if (!(await db.select().from(users).limit(1)).length) {
    const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
    const password = process.env.OWNER_PASSWORD;
    if (!email || !password) {
      console.warn("No users yet. Set OWNER_EMAIL and OWNER_PASSWORD, then deploy again to create the owner login.");
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`OWNER_PASSWORD needs at least ${MIN_PASSWORD_LENGTH} characters.`);
    } else {
      await db.insert(users).values({ email, passwordHash: await hashPassword(password), name: "Owner", role: "owner" });
      console.log("Created the owner login from OWNER_EMAIL.");
    }
  }
}
