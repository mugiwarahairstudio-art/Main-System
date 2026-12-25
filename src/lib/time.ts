export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** Bali time. UTC+8 all year, no daylight saving, so a fixed offset is exact. */
export const BUSINESS_TZ = "Asia/Makassar";
const OFFSET = "+08:00";
const OFFSET_MS = 8 * 3600_000;
const DAY_MS = 86400_000;

/** "YYYY-MM-DD" calendar day in business time. */
export type DateStr = string;

export const isDateStr = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toJSON()?.slice(0, 10) === s;

export const toBusinessDate = (at: Date): DateStr => new Date(at.getTime() + OFFSET_MS).toISOString().slice(0, 10);
/** "HH:mm" in business time. */
export const toBusinessTime = (at: Date): string => new Date(at.getTime() + OFFSET_MS).toISOString().slice(11, 16);
export const todayStr = (): DateStr => toBusinessDate(new Date());

/** Business-local date and "HH:mm" to an instant. */
export const businessDateTime = (date: DateStr, time = "00:00"): Date => new Date(`${date}T${time}:00${OFFSET}`);

export const addDays = (date: DateStr, days: number): DateStr =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

export const weekdayOf = (date: DateStr): Weekday => WEEKDAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7];

/** Half-open instants [start, end) covering whole business days, both dates included. Query with gte(start) and lt(end). */
export const dateRange = (from: DateStr, to: DateStr = from) => ({
  start: businessDateTime(from),
  end: businessDateTime(addDays(to, 1)),
});
export const dayRange = (date: DateStr) => dateRange(date);

export const firstOfMonth = (date: DateStr): DateStr => `${date.slice(0, 7)}-01`;
export const lastOfMonth = (date: DateStr): DateStr => {
  const [y, m] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
export const monthRange = (date: DateStr) => dateRange(firstOfMonth(date), lastOfMonth(date));

const fmt = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: BUSINESS_TZ, ...options });
  return (at: Date) => f.format(at);
};
/** "14:30" */
export const formatTime = fmt({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** "Fri, 25 Dec 2026" */
export const formatDate = fmt({ weekday: "short", day: "numeric", month: "short", year: "numeric" });
/** "Friday 25 December" */
export const formatLongDate = fmt({ weekday: "long", day: "numeric", month: "long" });
/** "25 Dec 2026, 14:30" */
export const formatDateTime = fmt({
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
/** "1 h 30 min" */
export const formatDuration = (min: number) =>
  [Math.floor(min / 60) ? `${Math.floor(min / 60)} h` : "", min % 60 ? `${min % 60} min` : ""].filter(Boolean).join(" ") || "0 min";
