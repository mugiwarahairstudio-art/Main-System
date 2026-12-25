"use client";

import { Delete } from "lucide-react";
import { useCallback, useEffect, useState, useTransition } from "react";
import { loginWithCode } from "../actions";

const LENGTH = 4;
const KEY = "grid min-h-16 place-items-center rounded-2xl text-2xl font-medium transition select-none disabled:opacity-50";

export function Keypad() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const press = useCallback((digit: string) => {
    if (busy || code.length >= LENGTH) return;
    const next = code + digit;
    setCode(next);
    setError(null);
    if (next.length < LENGTH) return;
    start(async () => {
      try {
        // On success the server moves this page to the POS.
        const res = await loginWithCode(next);
        setError(res?.error ?? null);
      } catch (e) {
        if (e instanceof Error && "digest" in e) throw e;
        setError("Could not reach the server. Check the internet connection.");
      }
      setCode("");
    });
  }, [busy, code]);
  const back = useCallback(() => { if (!busy) setCode((c) => c.slice(0, -1)); }, [busy]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, back]);

  return (
    <div className="mx-auto w-full max-w-72">
      <div role="status" aria-label={`${code.length} of ${LENGTH} digits entered`} className="flex justify-center gap-4">
        {Array.from({ length: LENGTH }, (_, i) => (
          <span key={i} className={`size-4 rounded-full border-2 border-ink ${i < code.length ? "bg-ink" : ""} ${busy ? "animate-pulse" : ""}`} />
        ))}
      </div>
      <p role="alert" className="my-4 min-h-10 text-center text-sm font-medium text-danger">{error}</p>
      <div className="grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" disabled={busy} onClick={() => press(d)} className={`${KEY} border border-line bg-surface hover:border-ink/40 active:bg-ink/6`}>{d}</button>
        ))}
        <span />
        <button type="button" disabled={busy} onClick={() => press("0")} className={`${KEY} border border-line bg-surface hover:border-ink/40 active:bg-ink/6`}>0</button>
        <button type="button" disabled={busy} aria-label="Delete the last digit" onClick={back} className={`${KEY} text-ink-soft hover:bg-ink/5`}><Delete className="size-6" strokeWidth={1.75} /></button>
      </div>
    </div>
  );
}
