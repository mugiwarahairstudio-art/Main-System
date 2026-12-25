"use client";

import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, businessDateTime, firstOfMonth, formatLongDate, lastOfMonth, weekdayOf, WEEKDAYS } from "@/lib/time";

export type Slot = { startsAt: string; time: string };
export type Day = { date: string; slots: Slot[] };

const monthName = (date: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

/** Month grid. The bar under each date shows how much of that day is still open. */
export function MonthCalendar({
  month,
  today,
  lastDay,
  days,
  loading,
  selected,
  onMonth,
  onSelect,
}: {
  month: string;
  today: string;
  lastDay: string;
  days: Day[];
  loading: boolean;
  selected: string | null;
  onMonth: (firstDay: string) => void;
  onSelect: (date: string) => void;
}) {
  const end = lastOfMonth(month);
  const dates = useMemo(() => {
    const list: string[] = [];
    for (let d = month; d <= end; d = addDays(d, 1)) list.push(d);
    return list;
  }, [month, end]);
  const slotCount = new Map(days.map((d) => [d.date, d.slots.length]));
  const most = Math.max(1, ...slotCount.values());
  const arrow = "grid size-11 place-items-center rounded-ui hover:bg-ink/6 disabled:opacity-30 disabled:pointer-events-none";

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" className={arrow} disabled={month <= firstOfMonth(today)} onClick={() => onMonth(firstOfMonth(addDays(month, -1)))}>
          <ChevronLeft aria-hidden className="size-5" />
          <span className="sr-only">Previous month</span>
        </button>
        <p aria-live="polite" className="text-lg font-bold">
          {monthName(month)}
        </p>
        <button type="button" className={arrow} disabled={addDays(end, 1) > lastDay} onClick={() => onMonth(addDays(end, 1))}>
          <ChevronRight aria-hidden className="size-5" />
          <span className="sr-only">Next month</span>
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center" aria-busy={loading}>
        {WEEKDAYS.map((d) => (
          <span key={d} aria-hidden className="pb-1 text-xs font-semibold text-ink-soft capitalize">
            {d}
          </span>
        ))}
        {dates.map((date, i) => {
          const open = loading ? 0 : (slotCount.get(date) ?? 0);
          const isSelected = date === selected;
          return (
            <button
              key={date}
              type="button"
              disabled={!open}
              aria-pressed={isSelected}
              aria-label={`${formatLongDate(businessDateTime(date))}, ${open ? `${open} times open` : loading ? "loading" : "no times"}`}
              onClick={() => onSelect(date)}
              style={i === 0 ? { gridColumnStart: WEEKDAYS.indexOf(weekdayOf(date)) + 1 } : undefined}
              className={cn(
                "flex aspect-square max-h-16 w-full flex-col items-center justify-center gap-1.5 rounded-ui font-semibold tabular-nums transition-colors",
                open ? "bg-surface ring-1 ring-line hover:ring-ink" : "font-normal text-ink-soft/60",
                loading && date >= today && "animate-pulse bg-ink/4",
                isSelected && "bg-ink text-white ring-ink",
              )}
            >
              <span className={cn(date === today && "underline decoration-2 underline-offset-4")}>{Number(date.slice(8))}</span>
              {open > 0 && (
                <span aria-hidden className={cn("h-1 w-7 overflow-hidden rounded-full", isSelected ? "bg-white/25" : "bg-ink/10")}>
                  <span className={cn("block h-full rounded-full", isSelected ? "bg-straw" : "bg-straw-deep")} style={{ width: `${Math.max(15, (open / most) * 100)}%` }} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const PARTS: [string, (hour: number) => boolean][] = [
  ["Morning", (h) => h < 12],
  ["Afternoon", (h) => h >= 12 && h < 17],
  ["Evening", (h) => h >= 17],
];

export function TimeList({ slots, selected, onSelect }: { slots: Slot[]; selected: string | null; onSelect: (slot: Slot) => void }) {
  return (
    <div className="space-y-5">
      {PARTS.map(([label, matches]) => {
        const part = slots.filter((s) => matches(Number(s.time.slice(0, 2))));
        return part.length ? (
          <div key={label} role="group" aria-label={label}>
            <p className="mb-2 text-sm font-semibold text-ink-soft">{label}</p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-2">
              {part.map((s) => (
                <button
                  key={s.startsAt}
                  type="button"
                  aria-pressed={s.startsAt === selected}
                  onClick={() => onSelect(s)}
                  className={cn(
                    "min-h-11 rounded-ui bg-surface font-semibold tabular-nums ring-1 ring-line transition-colors hover:ring-ink",
                    s.startsAt === selected && "bg-ink text-white ring-ink",
                  )}
                >
                  {s.time}
                </button>
              ))}
            </div>
          </div>
        ) : null;
      })}
    </div>
  );
}
