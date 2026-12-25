import type { Metadata } from "next";
import { LogOut, Wrench } from "lucide-react";
import { leavePos } from "@/app/login/actions";
import Link from "next/link";
import type { ReactNode } from "react";
import { LocationChooser, LocationSwitch, PosNav } from "@/features/pos/components/location";
import { getPosContext } from "@/features/pos/context";
import { posButton } from "@/features/pos/look";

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
    <div className="lg:flex">
      {/* A rail beside the register on tablets and computers, a bar at the bottom on phones. */}
      <aside className="z-20 border-line bg-surface max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:border-t max-lg:p-1 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-20 lg:shrink-0 lg:flex-col lg:items-stretch lg:border-r lg:p-2 print:hidden">
        <Link href="/pos" aria-label="Mugiwara POS" className="mx-auto mb-4 mt-2 grid size-10 place-items-center rounded-xl bg-straw text-lg font-semibold max-lg:hidden">M</Link>
        <PosNav />
      </aside>
      <div className="min-w-0 flex-1 max-lg:pb-20 print:pb-0">
        <header className="flex min-h-14 items-center gap-2 border-b border-line bg-surface px-4 py-1.5 lg:px-6 print:hidden">
          {choices.length > 1 ? <LocationSwitch choices={choices} current={location.id} /> : <span className="font-semibold">{location.name}</span>}
          <span className="ml-auto truncate text-sm text-ink-soft max-sm:hidden">{user.name}</span>
          <form action={leavePos} className="max-sm:ml-auto"><button className={posButton("ghost", "min-h-11 whitespace-nowrap text-sm")}><LogOut className="size-4" strokeWidth={1.75} />Sign out</button></form>
          {/* Opens the dashboard, which asks for the longer password unless that person is already signed in with it. */}
          <Link href="/admin" prefetch={false} aria-label="Open the dashboard" title="Open the dashboard" className={posButton("ghost", "size-11 min-h-11 px-0")}><Wrench className="size-5" strokeWidth={1.75} /></Link>
        </header>
        {/* The key drops a half-made check when the location changes: its staff belong to the other one. */}
        <main key={location.id}>{children}</main>
      </div>
    </div>
  );
}
