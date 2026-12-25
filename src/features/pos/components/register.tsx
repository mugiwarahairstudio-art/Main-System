"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { formatIDR } from "@/lib/money";
import { loadCheckAction, payCheckAction, saveCheckAction, voidCheckAction } from "../actions";
import { computeTotals, type Discount } from "../calc";
import type { Barber, CatalogItem, Client, LoadedCheck } from "../queries";
import type { CheckInput, PaymentInput } from "../schemas";
import { ClientDialog } from "./client-dialog";
import { PayDialog } from "./pay-dialog";
import { Button, Input, Select } from "@/components/ui";
import { ErrorNote, Modal, MoneyInput } from "./ui";

type Line = CheckInput["lines"][number] & { key: string; name: string; unitPriceIdr: number };
type Check = {
  saleId: string | null; // null until the first line is added
  receiptNo: string | null;
  booking: { id: string; label: string } | null;
  client: Client | null;
  lines: Line[];
  discount: Discount;
  tipIdr: number;
};
const EMPTY: Check = { saleId: null, receiptNo: null, booking: null, client: null, lines: [], discount: { type: "amount", value: 0 }, tipIdr: 0 };

export type RegisterProps = {
  catalog: CatalogItem[];
  barbers: Barber[];
  taxPct: number;
  taxLabel: string;
  drawerOpen: boolean;
  bookings: { id: string; time: string; client: string; barber: string | null; status: string }[];
  openChecks: { id: string; receiptNo: string; totalIdr: number; client: string | null; at: string }[];
};

export function Register({ catalog, barbers, taxPct, taxLabel, drawerOpen, bookings, openChecks }: RegisterProps) {
  const router = useRouter();
  const [check, setCheck] = useState<Check>(EMPTY);
  const [barberId, setBarberId] = useState<string | null>(barbers.length === 1 ? barbers[0].id : null);
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<"pay" | "client" | "discount" | "tip" | "cancel" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const categories = useMemo(() => [...new Set(catalog.map((c) => c.category))], [catalog]);
  const q = search.trim().toLowerCase();
  const shown = catalog.filter((c) => (q ? c.name.toLowerCase().includes(q) : !category || c.category === category));
  const totals = computeTotals({ lines: check.lines, discount: check.discount, taxPct, tipIdr: check.tipIdr });
  const missingBarber = check.lines.some((l) => l.kind === "service" && !l.staffId);
  const empty = check.lines.length === 0;

  function patch(p: Partial<Check>) {
    setError(null);
    setCheck((c) => ({ ...c, ...p }));
  }
  function reset() {
    setCheck(EMPTY);
    setDialog(null);
    setError(null);
  }
  function add(item: CatalogItem) {
    setError(null);
    setCheck((c) => {
      const staffId = item.kind === "service" ? (barberId ?? c.lines.find((l) => l.staffId)?.staffId ?? null) : null;
      const same = c.lines.find((l) => l.kind === item.kind && l.refId === item.id && l.staffId === staffId);
      const lines = same
        ? c.lines.map((l) => (l === same ? { ...l, qty: Math.min(99, l.qty + 1) } : l))
        : [...c.lines, {
            key: crypto.randomUUID(), kind: item.kind, refId: item.id, name: item.name, staffId, qty: 1,
            // A saved check or booking keeps the price it was made with.
            unitPriceIdr: c.lines.find((l) => l.kind === item.kind && l.refId === item.id)?.unitPriceIdr ?? item.priceIdr,
          }];
      return { ...c, saleId: c.saleId ?? crypto.randomUUID(), lines };
    });
  }
  function setLine(key: string, p: Partial<Line>) {
    patch({ lines: check.lines.map((l) => (l.key === key ? { ...l, ...p } : l)) });
  }
  function open(from: "check" | "booking", id: string) {
    start(async () => {
      const res = await loadCheckAction(from, id);
      if (!res.ok) return setError(res.error);
      const d: LoadedCheck = res.data;
      setError(null);
      setCheck({
        saleId: d.saleId ?? crypto.randomUUID(),
        receiptNo: d.receiptNo, booking: d.booking, client: d.client, tipIdr: d.tipIdr,
        discount: { type: "amount", value: d.discountIdr },
        // A barber who has since left can't be charged to; the cashier picks again.
        lines: d.lines.map((l) => ({ ...l, key: crypto.randomUUID(), staffId: barbers.some((b) => b.id === l.staffId) ? l.staffId : null })),
      });
    });
  }
  function payload(): CheckInput {
    return {
      saleId: check.saleId!, bookingId: check.booking?.id ?? null, customerId: check.client?.id ?? null,
      lines: check.lines.map(({ kind, refId, staffId, qty }) => ({ kind, refId, staffId, qty })),
      discount: check.discount, tipIdr: check.tipIdr, expectedTotalIdr: totals.totalIdr,
    };
  }
  /** A dropped connection rejects the call. The check stays on screen, and sending it again is safe. */
  function send(work: () => Promise<string | null>) {
    start(async () => {
      try {
        setError(await work());
      } catch {
        setError("Could not reach the server. Check the internet connection and try again. Trying again will not charge twice.");
      }
    });
  }
  const save = (printBill: boolean) => send(async () => {
    const res = await saveCheckAction(payload());
    if (!res.ok) return res.error;
    reset();
    if (printBill) router.push(`/pos/receipt/${res.data.saleId}`);
    return null;
  });
  const pay = (p: PaymentInput[]) => send(async () => {
    const res = await payCheckAction(payload(), p);
    if (!res.ok) return res.error;
    reset();
    router.push(`/pos/receipt/${res.data.saleId}`);
    return null;
  });
  const cancel = () => {
    if (!check.receiptNo) return reset();
    send(async () => {
      const res = await voidCheckAction(check.saleId!);
      if (!res.ok) return res.error;
      reset();
      return null;
    });
  };

  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_25rem]">
      <section aria-label="Services and products" className="min-w-0 space-y-4">
        {!drawerOpen && (
          <p className="rounded-ui border border-straw bg-straw/20 px-4 py-3 text-ink">
            The cash drawer is closed, so you can&apos;t take payments yet. <Link href="/pos/drawer" className="font-semibold underline">Open the drawer</Link>
          </p>
        )}

        {empty && (bookings.length > 0 || openChecks.length > 0) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {bookings.length > 0 && (
              <Picker title="Today's bookings">
                {bookings.map((b) => (
                  <PickRow key={b.id} disabled={busy} onClick={() => open("booking", b.id)} left={`${b.time}  ${b.client}`} right={b.barber ?? ""} />
                ))}
              </Picker>
            )}
            {openChecks.length > 0 && (
              <Picker title="Unpaid checks">
                {openChecks.map((c) => (
                  <PickRow key={c.id} disabled={busy} onClick={() => open("check", c.id)} left={c.client ?? c.receiptNo} right={formatIDR(c.totalIdr)} />
                ))}
              </Picker>
            )}
          </div>
        )}

        <div>
          <h2 className="mb-2 text-sm font-medium text-ink-soft">Who is doing the service?</h2>
          <div className="flex flex-wrap gap-2">
            {barbers.map((b) => (
              <Button key={b.id} variant={b.id === barberId ? "primary" : "outline"} aria-pressed={b.id === barberId} onClick={() => setBarberId(b.id)}>{b.name}</Button>
            ))}
            {!barbers.length && <p className="text-ink-soft">No staff at this location yet. Add them in the admin dashboard.</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input type="search" aria-label="Search services and products" placeholder="Search" className="sm:max-w-56" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Button variant={!category && !q ? "primary" : "outline"} onClick={() => { setCategory(null); setSearch(""); }}>All</Button>
          {categories.map((c) => (
            <Button key={c} variant={c === category && !q ? "primary" : "outline"} onClick={() => { setCategory(c); setSearch(""); }}>{c}</Button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {shown.map((item) => (
            <button key={item.kind + item.id} type="button" onClick={() => add(item)}
              className="flex min-h-24 flex-col justify-between rounded-xl border border-line bg-white p-3 text-left transition-colors hover:border-ink active:bg-paper">
              <span className="font-medium leading-snug">{item.name}</span>
              <span className="tabular-nums text-ink-soft">{formatIDR(item.priceIdr)}</span>
            </button>
          ))}
          {!shown.length && <p className="col-span-full py-6 text-ink-soft">Nothing found.</p>}
        </div>
      </section>

      <section id="check" aria-label="Check" className="flex scroll-mt-4 flex-col rounded-xl border border-line bg-white lg:sticky lg:top-4 lg:max-h-[calc(100dvh-6rem)] lg:self-start">
        <div className="flex items-center justify-between gap-2 border-b border-line p-4">
          <div>
            <h2 className="text-lg font-semibold">{check.receiptNo ? `Check ${check.receiptNo}` : "New check"}</h2>
            {check.booking && <p className="text-sm text-ink-soft">{check.booking.label}</p>}
          </div>
          {check.client ? (
            <div className="text-right">
              <p className="font-medium">{check.client.name}</p>
              <button type="button" className="min-h-8 text-sm text-ink-soft underline" onClick={() => setDialog("client")}>Change client</button>
            </div>
          ) : (
            <Button variant="outline" onClick={() => setDialog("client")}>Add client</Button>
          )}
        </div>

        <ul className="flex-1 divide-y divide-line overflow-y-auto px-4">
          {empty && <li className="py-10 text-center text-ink-soft">Tap a service to start the check.</li>}
          {check.lines.map((l) => (
            <li key={l.key} className="space-y-2 py-3">
              <div className="flex justify-between gap-3">
                <span className="font-medium">{l.name}</span>
                <span className="shrink-0 tabular-nums">{formatIDR(l.unitPriceIdr * l.qty)}</span>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" aria-label={l.qty === 1 ? `Remove ${l.name}` : `One less ${l.name}`} className="size-11 rounded-ui border border-line text-xl hover:bg-paper"
                  onClick={() => (l.qty === 1 ? patch({ lines: check.lines.filter((x) => x.key !== l.key) }) : setLine(l.key, { qty: l.qty - 1 }))}>
                  {l.qty === 1 ? "×" : "−"}
                </button>
                <span className="w-6 text-center tabular-nums">{l.qty}</span>
                <button type="button" aria-label={`One more ${l.name}`} className="size-11 rounded-ui border border-line text-xl hover:bg-paper"
                  onClick={() => setLine(l.key, { qty: Math.min(99, l.qty + 1) })}>+</button>
                {l.kind === "service" && (
                  <Select aria-label={`Who did the ${l.name}`} value={l.staffId ?? ""} onChange={(e) => setLine(l.key, { staffId: e.target.value || null })}
                    aria-invalid={!l.staffId} className="ml-auto w-36">
                    <option value="">Choose barber</option>
                    {barbers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </Select>
                )}
              </div>
            </li>
          ))}
        </ul>

        <div className="space-y-3 border-t border-line p-4">
          <dl className="space-y-1 tabular-nums">
            <Row label="Subtotal" value={formatIDR(totals.subtotalIdr)} />
            <Row label={check.discount.type === "percent" ? `Discount ${check.discount.value}%` : "Discount"} value={totals.discountIdr ? `−${formatIDR(totals.discountIdr)}` : "Add"} onClick={empty ? undefined : () => setDialog("discount")} />
            {taxPct > 0 && <Row label={`${taxLabel} ${taxPct}%`} value={formatIDR(totals.taxIdr)} />}
            <Row label="Tip" value={totals.tipIdr ? formatIDR(totals.tipIdr) : "Add"} onClick={empty ? undefined : () => setDialog("tip")} />
            <div className="flex items-baseline justify-between pt-1 text-2xl font-semibold"><dt>Total</dt><dd data-testid="total">{formatIDR(totals.totalIdr)}</dd></div>
          </dl>
          {missingBarber && <p className="text-sm text-danger">Choose a barber for each service.</p>}
          {dialog !== "pay" && <ErrorNote>{error}</ErrorNote>}
          <Button className="min-h-14 w-full text-lg" disabled={empty || missingBarber || busy || !drawerOpen} onClick={() => { setError(null); setDialog("pay"); }}>Take payment</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" disabled={empty || missingBarber || busy} onClick={() => save(true)}>Print bill</Button>
            <Button variant="outline" disabled={empty || missingBarber || busy} onClick={() => save(false)}>Save for later</Button>
          </div>
          {!empty && <Button variant="ghost" className="w-full" disabled={busy} onClick={() => setDialog("cancel")}>Cancel this check</Button>}
        </div>
      </section>

      {!empty && (
        <a href="#check" className="sticky bottom-3 z-10 flex min-h-14 items-center justify-between rounded-ui bg-ink px-5 text-lg font-semibold text-white shadow-lg lg:hidden">
          <span>View check</span><span className="tabular-nums">{formatIDR(totals.totalIdr)}</span>
        </a>
      )}

      {dialog === "pay" && <PayDialog totalIdr={totals.totalIdr} busy={busy} error={error} onPay={pay} onClose={() => setDialog(null)} />}
      {dialog === "client" && <ClientDialog onClose={() => setDialog(null)} onPick={(client) => { patch({ client }); setDialog(null); }} />}
      {dialog === "discount" && <DiscountDialog value={check.discount} onClose={() => setDialog(null)} onSave={(discount) => { patch({ discount }); setDialog(null); }} />}
      {dialog === "tip" && <TipDialog value={check.tipIdr} baseIdr={totals.subtotalIdr - totals.discountIdr} onClose={() => setDialog(null)} onSave={(tipIdr) => { patch({ tipIdr }); setDialog(null); }} />}
      {dialog === "cancel" && (
        <Modal title="Cancel this check?" onClose={() => setDialog(null)}>
          <p className="mb-4">{check.receiptNo ? `Check ${check.receiptNo} will be marked as cancelled.` : "Everything on it will be cleared."}</p>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setDialog(null)}>Keep it</Button>
            <Button variant="danger" className="flex-1" disabled={busy} onClick={cancel}>Cancel check</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Row({ label, value, onClick }: { label: string; value: string; onClick?: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-ink-soft">{label}</dt>
      <dd>{onClick ? <button type="button" aria-label={`${label}: ${value}`} className="min-h-9 underline underline-offset-4" onClick={onClick}>{value}</button> : value === "Add" ? "–" : value}</dd>
    </div>
  );
}

function Picker({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-white p-3">
      <h2 className="mb-1 px-2 text-sm font-medium text-ink-soft">{title}</h2>
      <ul className="max-h-56 overflow-y-auto">{children}</ul>
    </div>
  );
}

function PickRow({ left, right, ...rest }: { left: string; right: string; disabled: boolean; onClick: () => void }) {
  return (
    <li>
      <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 rounded-ui px-2 text-left hover:bg-paper" {...rest}>
        <span className="truncate font-medium">{left}</span><span className="shrink-0 text-sm text-ink-soft">{right}</span>
      </button>
    </li>
  );
}

function DiscountDialog({ value, onSave, onClose }: { value: Discount; onSave: (d: Discount) => void; onClose: () => void }) {
  const [amount, setAmount] = useState<number | null>(value.type === "amount" && value.value ? value.value : null);
  return (
    <Modal title="Discount" onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-4 gap-2">
          {[5, 10, 15, 20].map((p) => <Button key={p} variant="outline" onClick={() => onSave({ type: "percent", value: p })}>{p}%</Button>)}
        </div>
        <div>
          <label htmlFor="discount" className="mb-1 block text-sm font-medium">Or an amount</label>
          <MoneyInput id="discount" value={amount} onChange={setAmount} />
        </div>
        <Button className="w-full" onClick={() => onSave({ type: "amount", value: amount ?? 0 })}>{amount ? "Apply discount" : "No discount"}</Button>
      </div>
    </Modal>
  );
}

function TipDialog({ value, baseIdr, onSave, onClose }: { value: number; baseIdr: number; onSave: (n: number) => void; onClose: () => void }) {
  const [amount, setAmount] = useState<number | null>(value || null);
  return (
    <Modal title="Tip" onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {[5, 10, 15].map((p) => {
            const n = Math.round((baseIdr * p) / 100);
            return <Button key={p} variant="outline" className="py-2" onClick={() => onSave(n)}>{p}%<span className="block text-sm font-normal">{formatIDR(n)}</span></Button>;
          })}
        </div>
        <div>
          <label htmlFor="tip" className="mb-1 block text-sm font-medium">Or an amount</label>
          <MoneyInput id="tip" value={amount} onChange={setAmount} />
        </div>
        <Button className="w-full" onClick={() => onSave(amount ?? 0)}>{amount ? "Add tip" : "No tip"}</Button>
      </div>
    </Modal>
  );
}
