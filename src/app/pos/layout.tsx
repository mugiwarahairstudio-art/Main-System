import type { Metadata } from "next";
import { logout } from "@/app/login/actions";
import { Button } from "@/components/ui";
import Link from "next/link";
import type { ReactNode } from "react";
import { LocationChooser, LocationSwitch, PosNav } from "@/features/pos/components/location";
import { getPosContext } from "@/features/pos/context";

export const metadata: Metadata = { title: "POS", robots: { index: false } };

export const dynamic = "force-dynamic";

export default function PosLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper font-sans text-ink print:min-h-0 print:bg-white">
      {/* Not in Suspense: a signed-out visitor must be redirected before anything is sent. */}
      <Shell>{children}</Shell>
    </div>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  const { user, location, choices } = await getPosContext();
  if (!location) return <LocationChooser choices={choices} />;
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-white px-4 py-2 print:hidden">
        <PosNav />
        <div className="flex items-center gap-3">
          {choices.length > 1 ? <LocationSwitch choices={choices} current={location.id} /> : <span className="font-medium">{location.name}</span>}
          <span className="text-ink-soft">{user.name}</span>
          {user.role !== "cashier" && <Link href="/admin" className="flex min-h-11 items-center text-ink-soft underline-offset-4 hover:underline">Admin</Link>}
          <form action={logout}><Button type="submit" variant="ghost" className="whitespace-nowrap">Sign out</Button></form>
        </div>
      </header>
      {/* The key drops a half-made check when the location changes: its barbers belong to the other one. */}
      <main key={location.id}>{children}</main>
    </>
  );
}
