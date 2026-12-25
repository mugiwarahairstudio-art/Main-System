/** Turns the many ways a POS writes money, dates, phones and statuses into one form. */
import type { DateOrder } from "./fields";

export type Cell = string | number | boolean | Date | null;
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const ok = <T>(value: T): Parsed<T> => ({ ok: true, value });
const bad = (error: string): Parsed<never> => ({ ok: false, error });

export function text(cell: Cell | undefined): string {
  if (cell == null) return "";
  if (cell instanceof Date) return cell.toISOString().replace("T", " ").slice(0, 16);
  return String(cell).replace(/[\s\u00a0]+/g, " ").trim();
}

/** For comparing names: ignores case, accents, spacing and punctuation. */
export function nameKey(value: string): string {
  const key = value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return key || value.trim().toLowerCase();
}

/** Whole rupiah. "150.000", "150,000", "Rp 150.000,00", "150000.00", "150k" and "1,5jt" all work. */
export function parseMoney(cell: Cell): Parsed<number> {
  const limit = (n: number) =>
    Number.isFinite(n) && Math.abs(n) <= 2_000_000_000 ? ok(Math.round(n) || 0) : bad(`"${text(cell)}" is too large an amount`);
  if (typeof cell === "number") return limit(cell);
  const original = text(cell);
  let s = original.toLowerCase().replace(/idr|rp\.?/g, "").replace(/\s/g, "").replace(/[.,]-$/, "");
  let sign = 1;
  if (/^\(.*\)$/.test(s)) {
    sign = -1;
    s = s.slice(1, -1);
  }
  if (/^-|-$/.test(s) && s !== "-") {
    sign = -1;
    s = s.replace(/^-|-$/g, "");
  }
  if (s === "-") return ok(0);
  const fail = bad(`"${original}" is not an amount`);
  const m = /^([\d.,]*\d)(k|rb|ribu|jt|juta)?$/.exec(s);
  if (!m) return fail;
  const scale = !m[2] ? 1 : m[2].startsWith("j") ? 1_000_000 : 1000;
  const body = m[1];
  const last = Math.max(body.lastIndexOf("."), body.lastIndexOf(","));
  if (last < 0) return limit(sign * Number(body) * scale);

  const sep = body[last];
  const whole = body.slice(0, last);
  const tail = body.slice(last + 1);
  const mixed = /[.,]/.test(whole) && !whole.includes(sep);
  const repeated = whole.includes(sep);
  const decimal = !repeated && (mixed || scale > 1 || tail.length !== 3 || whole.length > 3);
  const integer = decimal ? whole : body;
  const groups = integer.split(/[.,]/);
  if (groups.length > 1) {
    const oneSeparator = new Set(integer.replace(/\d/g, "")).size === 1;
    if (!oneSeparator || !/^\d{1,3}$/.test(groups[0]) || groups.slice(1).some((g) => g.length !== 3)) return fail;
  }
  return limit(sign * Number(`${groups.join("") || "0"}${decimal ? `.${tail}` : ""}`) * scale);
}

export function parseQty(cell: Cell): Parsed<number> {
  const s = text(cell).replace(/^x|x$/gi, "").trim();
  const n = typeof cell === "number" ? cell : /^\d+([.,]0+)?$/.test(s) ? parseInt(s, 10) : NaN;
  return Number.isInteger(n) && n > 0 && n <= 10_000 ? ok(n) : bad(`"${text(cell)}" is not a whole quantity`);
}

export function parsePercent(cell: Cell): Parsed<number> {
  const s = text(cell);
  let n = typeof cell === "number" ? cell : Number(s.replace("%", "").replace(",", ".").trim() || NaN);
  // Excel stores 40% as 0.4.
  if (typeof cell === "number" && n > 0 && n < 1) n *= 100;
  return n >= 0 && n <= 100 ? ok(Math.round(n * 100) / 100) : bad(`"${s}" is not a percentage`);
}

/** Minutes, from "45", "45 min", "1h 30m", "1:30" or "1 jam 30 menit". */
export function parseDuration(cell: Cell): Parsed<number> {
  const s = text(cell).toLowerCase();
  const fail = bad(`"${s}" is not a duration`);
  let minutes: number;
  let m: RegExpExecArray | null;
  if (cell instanceof Date) minutes = cell.getUTCHours() * 60 + cell.getUTCMinutes();
  else if (typeof cell === "number") minutes = cell;
  else if ((m = /^(\d{1,2}):(\d{2})(:\d{2})?$/.exec(s))) minutes = Number(m[1]) * 60 + Number(m[2]);
  else if ((m = /^(?:(\d+(?:[.,]\d+)?)\s*(?:h|hr|hrs|hour|hours|jam))?\s*(?:(\d+)\s*(?:m|min|mins|minute|minutes|menit)?)?\.?$/.exec(s)) && (m[1] || m[2]))
    minutes = Number((m[1] ?? "0").replace(",", ".")) * 60 + Number(m[2] ?? 0);
  else return fail;
  minutes = Math.round(minutes);
  return minutes > 0 && minutes <= 24 * 60 ? ok(minutes) : fail;
}

export function parseActive(cell: Cell): boolean {
  if (typeof cell === "boolean") return cell;
  return !/^(no|n|0|false|inactive|in active|not active|disabled|archived|deleted|tidak|tidak aktif|nonaktif|non aktif)$/.test(nameKey(text(cell)));
}

/** `key` is for comparing, `display` for storing. Indonesian numbers become +62…, others keep their own code. */
export function parsePhone(cell: Cell): Parsed<{ key: string; display: string }> {
  const raw = text(cell);
  if (/^\d([.,]\d+)?e\+?\d+$/i.test(raw)) return bad(`phone "${raw}" was shortened by Excel and its digits are lost`);
  const hasCode = /^(\+|00)/.test(raw.replace(/[\s(]/g, ""));
  let digits = raw.replace(/\(0\)/g, "").replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 17) return bad(`"${raw}" is not a phone number`);
  if (hasCode) digits = digits.replace(/^00/, "").replace(/^620/, "62");
  else if (/^62\d{8,}$/.test(digits)) digits = digits.replace(/^620/, "62");
  // Indonesian mobiles start 08 and Bali landlines 036. Other local formats could be from any country.
  else if (/^0(8|36)/.test(digits)) digits = `62${digits.slice(1)}`;
  // Spreadsheets drop the leading zero of 0812…
  else if (/^8\d{8,11}$/.test(digits)) digits = `62${digits}`;
  else return ok({ key: digits, display: digits });
  return ok({ key: digits, display: `+${digits}` });
}

export function parseEmail(cell: Cell): Parsed<string> {
  const s = text(cell).toLowerCase();
  return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s) ? ok(s) : bad(`"${s}" is not an email address`);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may|mei", "jun", "jul", "aug|agu|ags", "sep", "oct|okt", "nov", "dec|des"].map(
  (m) => new RegExp(`^(${m})`),
);
const SLASHED = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/;

/** Looks for a day above 12 to learn whether a file writes day or month first. */
export function detectDateOrder(cells: Cell[]): { order: DateOrder; unclear: boolean } {
  let dayFirst = 0;
  let monthFirst = 0;
  let slashed = 0;
  for (const cell of cells) {
    const m = typeof cell === "string" ? SLASHED.exec(cell.trim()) : null;
    if (!m) continue;
    slashed++;
    if (Number(m[1]) > 12) dayFirst++;
    else if (Number(m[2]) > 12) monthFirst++;
  }
  return { order: monthFirst > dayFirst ? "mdy" : "dmy", unclear: slashed > 0 && (dayFirst === 0) === (monthFirst === 0) };
}

type Clock = { h: number; m: number; s: number };

function parseClock(value: string): Clock | null {
  const m = /^(\d{1,2})[:.](\d{2})(?:[:.](\d{2})(?:\.\d+)?)?\s*(am|pm)?\s*(?:wita)?$/i.exec(value.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const half = m[4]?.toLowerCase();
  if (half && (h < 1 || h > 12)) return null;
  if (half) h = (h % 12) + (half === "pm" ? 12 : 0);
  const clock = { h, m: Number(m[2]), s: Number(m[3] ?? 0) };
  return clock.h < 24 && clock.m < 60 && clock.s < 60 ? clock : null;
}

/** Bali has no daylight saving, so its clock is always UTC+8 (see BUSINESS_TZ in src/lib/time.ts). */
const BALI_OFFSET_MS = 8 * 3_600_000;

/**
 * An instant, reading the written date and time as Bali time unless it carries its own offset.
 * Dates without a time are set to noon so they stay on the same day everywhere.
 */
export function parseDate(cell: Cell, order: DateOrder, timeCell: Cell = null): Parsed<Date> {
  const original = text(cell);
  const fail = bad(`"${original}" is not a date`);
  let time: Clock | null = null;
  const timeText = text(timeCell);
  if (timeCell instanceof Date) time = { h: timeCell.getUTCHours(), m: timeCell.getUTCMinutes(), s: timeCell.getUTCSeconds() };
  else if (timeText) {
    time = parseClock(timeText);
    if (!time) return bad(`"${timeText}" is not a time`);
  }

  const build = (y: number, mo: number, d: number, own: Clock | null, offsetMs = BALI_OFFSET_MS): Parsed<Date> => {
    const c = time ?? own ?? { h: 12, m: 0, s: 0 };
    const wall = new Date(Date.UTC(y, mo - 1, d, c.h, c.m, c.s));
    if (y < 1990 || y > 2100 || wall.getUTCMonth() !== mo - 1 || wall.getUTCDate() !== d) return fail;
    return ok(new Date(wall.getTime() - offsetMs));
  };
  const fromWall = (w: Date) => {
    const c = { h: w.getUTCHours(), m: w.getUTCMinutes(), s: w.getUTCSeconds() };
    return build(w.getUTCFullYear(), w.getUTCMonth() + 1, w.getUTCDate(), c.h || c.m || c.s ? c : null);
  };

  if (cell instanceof Date) return Number.isNaN(cell.getTime()) ? fail : fromWall(cell);
  const n = typeof cell === "number" ? cell : /^\d{5}(\.\d+)?$|^\d{10}$|^\d{13}$/.test(original) ? Number(original) : NaN;
  if (n >= 30_000 && n < 80_000) return fromWall(new Date(Math.round((n - 25_569) * 86_400) * 1000));
  if (n >= 6e8 && n < 5e9) return ok(new Date(n * 1000));
  if (n >= 6e11 && n < 5e12) return ok(new Date(n));

  let rest: string;
  let ymd: [number, number, number];
  let m: RegExpExecArray | null;
  const s = original.replace(/^\p{L}+,\s*/u, "");
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s))) ymd = [Number(m[1]), Number(m[2]), Number(m[3])];
  else if ((m = SLASHED.exec(s))) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    ymd = order === "dmy" ? [y, b, a] : [y, a, b];
  } else if ((m = /^(\d{1,2})[\s-]+(\p{L}{3,})\.?[\s,-]+(\d{4}|\d{2})(?!\d)/u.exec(s)))
    ymd = [Number(m[3].length === 2 ? `20${m[3]}` : m[3]), monthOf(m[2]), Number(m[1])];
  else if ((m = /^(\p{L}{3,})\.?\s+(\d{1,2}),?\s+(\d{4})(?!\d)/u.exec(s))) ymd = [Number(m[3]), monthOf(m[1]), Number(m[2])];
  else return fail;

  rest = s.slice(m[0].length).replace(/^[\sT,]+|^\s*(at|pukul)\s+/i, "").trim();
  if (!rest) return build(...ymd, null);
  const zone = /\s*(?:(z|utc|gmt)|([+-])(\d{2}):?(\d{2})?)$/i.exec(rest);
  if (zone) rest = rest.slice(0, zone.index);
  const clock = parseClock(rest);
  if (!clock) return fail;
  if (!zone || time) return build(...ymd, clock);
  const offset = zone[1] ? 0 : (zone[2] === "-" ? -1 : 1) * (Number(zone[3]) * 60 + Number(zone[4] ?? 0)) * 60_000;
  return build(...ymd, clock, offset);
}

function monthOf(word: string): number {
  return MONTHS.findIndex((re) => re.test(word.toLowerCase())) + 1;
}

export type PaymentMethod = "cash" | "card" | "qris" | "transfer" | "other";

export function parseMethod(value: string): PaymentMethod {
  const key = nameKey(value);
  const hits = new Set<PaymentMethod>();
  if (/\b(cash|tunai|kas)\b/.test(key)) hits.add("cash");
  if (/\b(qris|gopay|go pay|ovo|dana|shopeepay|shopee pay|linkaja|e ?wallet)\b/.test(key)) hits.add("qris");
  if (/\b(transfer|bank transfer|tf|virtual account|va|wire)\b/.test(key)) hits.add("transfer");
  else if (/\b(card|credit|debit|visa|mastercard|master|amex|jcb|edc|kartu|kredit)\b/.test(key)) hits.add("card");
  // "Cash + card" gives no split, so it isn't counted as either.
  return hits.size === 1 ? [...hits][0] : "other";
}

export type SaleStatus = "paid" | "void" | "refunded" | "open";

export function parseStatus(value: string): SaleStatus | null {
  const key = nameKey(value);
  if (!key || /^(paid|completed?|closed|success(ful)?|settled|settlement|done|finished|lunas|selesai|berhasil|sukses|sale|sales)$/.test(key)) return "paid";
  if (/^(void(ed)?|cancell?ed|deleted|failed|expired|batal|dibatalkan|gagal)$/.test(key)) return "void";
  if (/^(refund(ed)?|fully refunded|returned|dikembalikan)$/.test(key)) return "refunded";
  if (/^(open|unpaid|pending|draft|hold|on hold|belum bayar|belum lunas|not paid)$/.test(key)) return "open";
  return null;
}
