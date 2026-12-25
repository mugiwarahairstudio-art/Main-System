"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { CalendarDays, ChartNoAxesColumn, Clock, House, KeyRound, MapPin, Package, Receipt, ReceiptText, Scissors, Upload, UserRound, Users } from "lucide-react";
import { selectLocation } from "./actions";
import { inputCls } from "./ui";

const ICONS = {
  overview: House, bookings: CalendarDays, customers: Users, financials: ChartNoAxesColumn, sales: Receipt, shifts: Clock, services: Scissors,
  products: Package, staff: UserRound, locations: MapPin, team: KeyRound, settings: ReceiptText, import: Upload,
};
export type NavGroup = { label: string; items: { href: string; label: string; icon: keyof typeof ICONS }[] };

export function Nav({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="-mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:block lg:space-y-5 lg:px-0">
      {groups.map((g) => (
        <div key={g.label} className="flex gap-1 lg:block lg:space-y-0.5">
          <p className="hidden px-3 pb-1 text-xs text-ink-soft lg:block">{g.label}</p>
          {g.items.map((i) => {
            const on = i.href === "/admin" ? path === "/admin" : path === i.href || path.startsWith(`${i.href}/`);
            const Icon = ICONS[i.icon];
            return (
              <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
                className={`flex min-h-9 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-sm transition-colors ${on ? "bg-ink/6 font-semibold text-ink" : "text-ink-soft hover:bg-ink/5 hover:text-ink"}`}>
                <Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden /> {i.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function LocationSelect({ options, value }: { options: { id: string; name: string }[]; value: string }) {
  const [pending, start] = useTransition();
  return (
    <select aria-label="Location shown" className={inputCls} value={value} disabled={pending}
      onChange={(e) => { const id = e.target.value; start(() => selectLocation(id)); }}>
      <option value="all">All locations</option>
      {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  );
}
