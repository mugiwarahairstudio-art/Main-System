import "server-only";
import { addDays, daysBetween, fmtDay, type Range } from "./dates";
import { revenueByPeriod } from "./queries";
import type { ChartPoint, ChartSeries } from "./revenue-chart";

// Order matters: neighbouring colours stay distinguishable for colour-blind readers.
const COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];

/** Daily columns for short ranges, monthly for long ones. A location keeps its colour whatever is filtered. */
export async function revenueChart(all: { id: string; name: string }[], ids: string[], r: Pick<Range, "from" | "to">) {
  const unit = daysBetween(r.from, r.to) > 62 ? "month" : "day";
  const rows = await revenueByPeriod(ids, r, unit);
  const keys: string[] = [];
  if (unit === "day") for (let d = r.from; d <= r.to; d = addDays(d, 1)) keys.push(d);
  else for (let m = r.from.slice(0, 7); m <= r.to.slice(0, 7); m = addDays(`${m}-01`, 32).slice(0, 7)) keys.push(m);
  const points: ChartPoint[] = keys.map((k) => ({
    label: unit === "day" ? fmtDay(k, { day: "numeric", month: "short" }) : fmtDay(`${k}-01`, { month: "short", year: "numeric" }),
    values: Object.fromEntries(rows.filter((x) => x.period === k).map((x) => [x.locationId, x.revenue])),
  }));
  const series: ChartSeries[] = all.map((l, i) => ({ id: l.id, name: l.name, color: COLORS[i % COLORS.length] })).filter((s) => ids.includes(s.id));
  return { points, series, unit };
}
