import type { WeekHours } from "@/db/schema";
import { WEEKDAYS } from "@/lib/time";
import { inputCls } from "./ui";

const NAMES = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

/** Seven open/close pairs. Leaving a day blank means closed. */
export function HoursFields({ value }: { value: WeekHours }) {
  return (
    <fieldset className="text-sm">
      <legend className="mb-1 font-medium">Hours <span className="font-normal text-ink-soft">(leave a day blank for closed)</span></legend>
      <div className="space-y-1.5">
        {WEEKDAYS.map((d) => (
          <div key={d} className="grid grid-cols-[6rem_1fr_1fr] items-center gap-2">
            <span>{NAMES[d]}</span>
            <input type="time" name={`open-${d}`} aria-label={`${NAMES[d]} opens`} defaultValue={value[d]?.open ?? ""} className={inputCls} />
            <input type="time" name={`close-${d}`} aria-label={`${NAMES[d]} closes`} defaultValue={value[d]?.close ?? ""} className={inputCls} />
          </div>
        ))}
      </div>
    </fieldset>
  );
}
/** "10:00 to 20:00 every day", or one line for each run of equal days. */
export function hoursSummary(h: WeekHours): string {
  const runs: { from: string; to: string; text: string }[] = [];
  for (const d of WEEKDAYS) {
    const text = h[d] ? `${h[d].open} to ${h[d].close}` : "closed";
    const last = runs.at(-1);
    if (last?.text === text) last.to = d;
    else runs.push({ from: d, to: d, text });
  }
  const cap = (d: string) => d[0].toUpperCase() + d.slice(1);
  return runs.length === 1 ? `${cap(runs[0].text)} every day` : runs.map((r) => `${cap(r.from)}${r.to === r.from ? "" : `–${cap(r.to)}`} ${r.text}`).join(", ");
}
