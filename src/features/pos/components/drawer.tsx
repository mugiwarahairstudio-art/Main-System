"use client";

import { useState, useTransition } from "react";
import { differenceText } from "../calc";
import { closeShiftAction, openShiftAction } from "../actions";
import { Button } from "@/components/ui";
import { ErrorNote, MoneyInput } from "./ui";

export function OpenDrawer() {
  const [cash, setCash] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <form
      className="max-w-md space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await openShiftAction(cash ?? 0);
          setError(res.ok ? null : res.error);
          if (res.ok) setCash(null);
        });
      }}
    >
      <p>Count the cash in the drawer before the first client. The app uses it to work out what should be there at closing.</p>
      <div>
        <label htmlFor="opening" className="mb-1 block text-sm font-medium">Cash in the drawer now</label>
        <MoneyInput id="opening" value={cash} onChange={setCash} />
      </div>
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" className="min-h-14 w-full text-lg" disabled={busy}>{busy ? "Opening…" : "Open the drawer"}</Button>
    </form>
  );
}

export function CloseDrawer({ expectedCashIdr }: { expectedCashIdr: number }) {
  const [counted, setCounted] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (counted === null) return;
        start(async () => {
          const res = await closeShiftAction(counted);
          setError(res.ok ? null : res.error);
          if (res.ok) setCounted(null);
        });
      }}
    >
      <div>
        <label htmlFor="counted" className="mb-1 block text-sm font-medium">Cash you counted</label>
        <MoneyInput id="counted" value={counted} onChange={setCounted} />
      </div>
      {counted !== null && <p className="flex justify-between"><span>Difference</span><strong className="tabular-nums">{differenceText(counted, expectedCashIdr)}</strong></p>}
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" className="min-h-14 w-full text-lg" disabled={busy || counted === null}>{busy ? "Closing…" : "Close the drawer"}</Button>
    </form>
  );
}
