// Calendar helpers for the admin. Bali (Asia/Makassar) is UTC+8 all year, so day boundaries are a fixed offset.
const OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** "YYYY-MM-DD" of an instant, in the studio's timezone. */
export function dayKey(d: Date): string {
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}
export const today = () => dayKey(new Date());
/** The instant a studio day begins. */
export const dayStart = (key: string) => new Date(Date.parse(`${key}T00:00:00Z`) - OFFSET_MS);
export function addDays(key: string, n: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}
export function isDayKey(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}
/** Monday of the week containing the day. */
export function weekStart(key: string): string {
  const dow = new Date(`${key}T00:00:00Z`).getUTCDay();
  return addDays(key, -((dow + 6) % 7));
}
export const monthStart = (key: string) => `${key.slice(0, 7)}-01`;
/** Minutes since studio midnight. */
export function minuteOfDay(d: Date): number {
  const l = new Date(d.getTime() + OFFSET_MS);
  return l.getUTCHours() * 60 + l.getUTCMinutes();
}
/** Instant for a studio day and an "HH:MM" clock time. */
export const atTime = (key: string, hhmm: string) => new Date(Date.parse(`${key}T${hhmm}:00Z`) - OFFSET_MS);

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Makassar", ...o });
const timeF = fmt({ hour: "2-digit", minute: "2-digit", hour12: false });
const dateTimeF = fmt({ day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
export const fmtTime = (d: Date) => timeF.format(d);
export const fmtDateTime = (d: Date | null) => (d ? dateTimeF.format(d) : "–");
export function fmtDay(key: string, o: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }).format(new Date(`${key}T00:00:00Z`));
}

export type Range = { from: string; to: string; preset: string };
export const PRESETS = [
  ["today", "Today"],
  ["7d", "Last 7 days"],
  ["month", "This month"],
  ["last-month", "Last month"],
  ["year", "This year"],
] as const;

/** Both ends are inclusive studio days. */
export function parseRange(sp: { range?: string; from?: string; to?: string }, fallback = "month"): Range {
  const t = today();
  if (isDayKey(sp.from) && isDayKey(sp.to)) {
    return sp.from <= sp.to ? { from: sp.from, to: sp.to, preset: "custom" } : { from: sp.to, to: sp.from, preset: "custom" };
  }
  const preset = PRESETS.some(([k]) => k === sp.range) ? sp.range! : fallback;
  switch (preset) {
    case "today":
      return { from: t, to: t, preset };
    case "7d":
      return { from: addDays(t, -6), to: t, preset };
    case "last-month": {
      const end = addDays(monthStart(t), -1);
      return { from: monthStart(end), to: end, preset };
    }
    case "year":
      return { from: `${t.slice(0, 4)}-01-01`, to: t, preset };
    default:
      return { from: monthStart(t), to: t, preset: "month" };
  }
}
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
}
