"use client";

import { ArrowLeftRight, Banknote, CreditCard, QrCode } from "lucide-react";
import { useState } from "react";
import { formatIDR } from "@/lib/money";
import { cashSuggestions } from "../calc";
import { METHOD_LABEL, PAYMENT_METHODS, type PayMethod, type PaymentInput } from "../schemas";
import { Button, ErrorNote, Input, Modal, MoneyInput } from "./ui";

const REFERENCE_LABEL: Record<PayMethod, string> = {
  cash: "",
  card: "Approval code from the card machine (optional)",
  qris: "QRIS reference (optional)",
  transfer: "Transfer reference (optional)",
};

const ICON = { cash: Banknote, card: CreditCard, qris: QrCode, transfer: ArrowLeftRight };

export function PayDialog({ totalIdr, busy, error, onPay, onClose }: {
  totalIdr: number; busy: boolean; error: string | null; onPay: (p: PaymentInput[]) => void; onClose: () => void;
}) {
  const [taken, setTaken] = useState<PaymentInput[]>([]);
  const [method, setMethod] = useState<PayMethod>("cash");
  const [amount, setAmount] = useState<number | null>(null);
  const [reference, setReference] = useState("");

  const due = totalIdr - taken.reduce((s, p) => s + p.amountIdr, 0);
  const entered = amount ?? due;
  const applied = Math.min(entered, due);
  const change = method === "cash" ? Math.max(0, entered - due) : 0;
  const tooMuch = method !== "cash" && entered > due;
  const finishes = due === 0 || applied === due;

  function current(): PaymentInput {
    return { method, amountIdr: applied, tenderedIdr: method === "cash" ? entered : null, reference: method === "cash" ? null : reference.trim() || null };
  }
  function submit() {
    if (due === 0) return onPay(taken);
    if (finishes) return onPay([...taken, current()]);
    setTaken([...taken, current()]);
    setAmount(null);
    setReference("");
  }

  return (
    <Modal title="Take payment" onClose={busy ? () => {} : onClose}>
      <div className="space-y-4">
        <div className="flex items-baseline justify-between">
          <span className="text-ink-soft">{taken.length ? "Still to pay" : "To pay"}</span>
          <span className="text-3xl font-semibold tracking-tight tabular-nums">{formatIDR(due)}</span>
        </div>

        {taken.length > 0 && (
          <ul className="divide-y divide-line/70 rounded-xl bg-paper px-4">
            {taken.map((p, i) => (
              <li key={i} className="flex items-center justify-between py-1">
                <span>{METHOD_LABEL[p.method]}</span>
                <span className="flex items-center gap-1 tabular-nums">
                  {formatIDR(p.amountIdr)}
                  <Button variant="ghost" disabled={busy} onClick={() => setTaken(taken.filter((_, n) => n !== i))}>Remove</Button>
                </span>
              </li>
            ))}
          </ul>
        )}

        {due > 0 && (
          <>
            <div role="group" aria-label="Payment method" className="grid grid-cols-2 gap-2">
              {PAYMENT_METHODS.map((m) => {
                const Icon = ICON[m];
                return (
                  <Button key={m} variant={m === method ? "chosen" : "outline"} aria-pressed={m === method} className="min-h-14"
                    onClick={() => { setMethod(m); setAmount(null); setReference(""); }}>
                    <Icon className="size-5" strokeWidth={1.75} />{METHOD_LABEL[m]}
                  </Button>
                );
              })}
            </div>
            <div>
              <label htmlFor="pay-amount" className="mb-1 block text-sm font-medium">{method === "cash" ? "Cash received" : "Amount"}</label>
              <MoneyInput id="pay-amount" value={entered} onChange={(n) => setAmount(n ?? 0)} />
            </div>
            {method === "cash" ? (
              <div className="grid grid-cols-2 gap-2">
                {cashSuggestions(due).map((n) => (
                  <Button key={n} variant="outline" onClick={() => setAmount(n)}>{n === due ? "Exact amount" : formatIDR(n)}</Button>
                ))}
              </div>
            ) : (
              <div>
                <label htmlFor="pay-ref" className="mb-1 block text-sm font-medium">{REFERENCE_LABEL[method]}</label>
                <Input id="pay-ref"  maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} />
              </div>
            )}
          </>
        )}

        {change > 0 && (
          <p className="flex items-baseline justify-between rounded-xl bg-emerald-100 px-4 py-3 text-emerald-900">
            <span>Change to give back</span><span className="text-xl font-semibold tabular-nums">{formatIDR(change)}</span>
          </p>
        )}
        {tooMuch && <ErrorNote>That is more than the client owes.</ErrorNote>}
        <ErrorNote>{error}</ErrorNote>

        <Button className="min-h-14 w-full text-lg" disabled={busy || tooMuch || (due > 0 && entered <= 0)} onClick={submit}>
          {busy ? "Saving…" : finishes ? "Finish payment" : `Add ${formatIDR(applied)} and split the rest`}
        </Button>
      </div>
    </Modal>
  );
}
