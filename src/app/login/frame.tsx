import Link from "next/link";
import { Wrench } from "lucide-react";
import type { ReactNode } from "react";

/** The page around every staff sign-in screen. */
export function LoginFrame({ title, tools, children }: { title: string; tools?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="flex min-h-16 items-center justify-between px-4 lg:px-6">
        <p className="flex items-center gap-2.5 font-semibold">
          <span aria-hidden className="grid size-8 place-items-center rounded-xl bg-straw">M</span>Mugiwara
        </p>
        {tools && (
          <Link href="/login" prefetch={false} aria-label="Open the dashboard" title="Open the dashboard"
            className="grid size-12 place-items-center rounded-xl text-ink-soft hover:bg-ink/5 hover:text-ink">
            <Wrench className="size-5" strokeWidth={1.75} />
          </Link>
        )}
      </header>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 pb-20">
        <h1 className="mb-6 text-center text-2xl font-semibold tracking-tight">{title}</h1>
        {children}
      </main>
    </div>
  );
}
