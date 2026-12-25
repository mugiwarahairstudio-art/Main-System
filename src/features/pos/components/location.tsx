"use client";

import { ReceiptText, Scissors, WalletMinimal } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { chooseLocationAction } from "../actions";
import { Button, Select } from "./ui";

type Choice = { id: string; name: string };

export function LocationChooser({ choices }: { choices: Choice[] }) {
  const [busy, start] = useTransition();
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Which location are you working at?</h1>
      {choices.length ? choices.map((c) => (
        <Button key={c.id} variant="outline" className="min-h-16 w-full text-lg" disabled={busy} onClick={() => start(async () => { await chooseLocationAction(c.id); })}>{c.name}</Button>
      )) : <p>Your login is not linked to a location yet. Ask the owner to set one in the admin dashboard.</p>}
    </div>
  );
}

export function LocationSwitch({ choices, current }: { choices: Choice[]; current: string }) {
  const [busy, start] = useTransition();
  return (
    <Select aria-label="Location" className="min-h-11 w-auto max-w-56 text-sm" value={current} disabled={busy}
      onChange={(e) => { const id = e.target.value; start(async () => { await chooseLocationAction(id); }); }}>
      {choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </Select>
  );
}

const TABS = [["/pos", "Register", Scissors], ["/pos/sales", "Sales", ReceiptText], ["/pos/drawer", "Drawer", WalletMinimal]] as const;

export function PosNav() {
  const path = usePathname();
  return (
    <nav aria-label="POS" className="flex gap-1 max-md:w-full lg:flex-col">
      {TABS.map(([href, label, Icon]) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
          className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-medium transition-colors lg:min-h-16 lg:flex-none ${path === href ? "bg-ink/6 text-ink" : "text-ink-soft hover:text-ink"}`}>
          <Icon className="size-5" strokeWidth={1.75} />{label}
        </Link>
      ))}
    </nav>
  );
}
