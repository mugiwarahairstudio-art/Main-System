"use client";

import { Button } from "@/components/ui";

export default function SiteError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-5 py-24">
      <h1 className="font-display text-3xl">This page did not load</h1>
      <p className="mt-3 mb-6 text-ink-soft">Something went wrong on our side. Trying again usually fixes it.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
