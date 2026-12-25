import Form from "next/form";
import { PRESETS, type Range } from "./dates";
import { btnGhost, inputCls, Tabs } from "./ui";

export function RangePicker({ base, range }: { base: string; range: Range }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Tabs active={range.preset} items={PRESETS.map(([key, label]) => ({ key, label, href: `${base}?range=${key}` }))} />
      <Form action={base} key={`${range.from}${range.to}`} className="flex max-w-full flex-wrap items-center gap-2 text-sm">
        <input type="date" name="from" aria-label="From" defaultValue={range.from} className={`${inputCls} !w-36`} />
        <span>to</span>
        <input type="date" name="to" aria-label="To" defaultValue={range.to} className={`${inputCls} !w-36`} />
        <button className={btnGhost}>Show</button>
      </Form>
    </div>
  );
}
