import { eq } from "drizzle-orm";
import { db, type DbOrTx } from "@/db";
import { settings } from "@/db/schema";

/** Every studio-wide setting and its default. Add new keys here. */
export const SETTING_DEFAULTS = {
  /** Percent added to (subtotal - discount). Zero until the owner confirms a rate. */
  taxRatePct: 0,
  taxLabel: "Tax",
  receiptHeader: "",
  receiptFooter: "Thank you. See you next time.",
};
export type Settings = typeof SETTING_DEFAULTS;

export async function getSettings(on: DbOrTx = db): Promise<Settings> {
  const rows = await on.select().from(settings);
  const known = rows.filter((r) => r.key in SETTING_DEFAULTS).map((r) => [r.key, r.value]);
  return { ...SETTING_DEFAULTS, ...Object.fromEntries(known) };
}

export async function getSetting<K extends keyof Settings>(key: K, on: DbOrTx = db): Promise<Settings[K]> {
  const [row] = await on.select().from(settings).where(eq(settings.key, key));
  return row ? (row.value as Settings[K]) : SETTING_DEFAULTS[key];
}

/** The caller must have checked the user's role and validated the value. */
export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K], on: DbOrTx = db) {
  await on
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}

/** Whole-rupiah tax on an amount after discount. */
export const calcTax = (taxableIdr: number, ratePct: number) => Math.round((taxableIdr * ratePct) / 100);
