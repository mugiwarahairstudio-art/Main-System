"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { selectLocation } from "./actions";
import { inputCls } from "./ui";

export type NavGroup = { label: string; items: { href: string; label: string }[] };

export function Nav({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto lg:block lg:space-y-5">
      {groups.map((g) => (
        <div key={g.label} className="flex gap-1 lg:block">
          <p className="hidden px-3 pb-1 text-xs text-white/65 lg:block">{g.label}</p>
          {g.items.map((i) => {
            const on = i.href === "/admin" ? path === "/admin" : path === i.href || path.startsWith(`${i.href}/`);
            return (
              <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
                className={`block whitespace-nowrap rounded-ui px-3 py-1.5 text-sm ${on ? "bg-white text-ink" : "text-white/85 hover:bg-white/10"}`}>
                {i.label}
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
