"use client";

import { Clock, Minus, Plus, Printer, Scissors, Search, Trash2, UserRound, UserRoundPlus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { formatIDR } from "@/lib/money";
import { loadCheckAction, payCheckAction, saveCheckAction, voidCheckAction } from "../actions";
import { computeTotals, type Discount } from "../calc";
import { PANEL, posButton } from "../look";
import type { Barber, CatalogItem, Client, LoadedCheck } from "../queries";
import type { CheckInput, PaymentInput } from "../schemas";
import { ClientDialog } from "./client-dialog";
import { PayDialog } from "./pay-dialog";
import { Button, ErrorNote, Input, Modal, MoneyInput, Select } from "./ui";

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

  const blocked = empty || missingBarber || busy;
  const inCheck = (item: CatalogItem) => check.lines.reduce((n, l) => (l.kind === item.kind && l.refId === item.id ? n + l.qty : n), 0);

  return (
    <div className="grid lg:h-[calc(100dvh-3.5rem)] lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section aria-label="Services and products" className="min-w-0 space-y-5 p-4 lg:overflow-y-auto lg:p-6">
        {!drawerOpen && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-100 py-3 pl-5 pr-3 text-amber-900">
            <p className="font-medium">Open the cash drawer to start taking payments.</p>
            <Link href="/pos/drawer" className={posButton("outline", "min-h-11")}>Open the drawer</Link>
          </div>
        )}

        {empty && bookings.length > 0 && (
          <Strip title="Today's bookings">
            {bookings.map((b) => (
              <StripCard key={b.id} disabled={busy} onClick={() => open("booking", b.id)} top={b.time} name={b.client} note={b.barber ?? ""} />
            ))}
          </Strip>
        )}
        {empty && openChecks.length > 0 && (
          <Strip title="Unpaid checks">
            {openChecks.map((c) => (
              <StripCard key={c.id} disabled={busy} onClick={() => open("check", c.id)} top={formatIDR(c.totalIdr)} name={c.client ?? "Walk-in"} note={c.receiptNo} />
            ))}
          </Strip>
        )}

        <div>
          <h2 className="mb-2.5 text-[15px] font-semibold">Who is doing the service?</h2>
          <div className="flex flex-wrap gap-2">
            {barbers.map((b) => {
              const on = b.id === barberId;
              return (
                <button key={b.id} type="button" aria-pressed={on} onClick={() => setBarberId(b.id)}
                  className={`flex min-h-12 items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-5 font-medium transition-colors border ${on ? "border-ink bg-ink/6" : "border-line bg-surface hover:border-ink/40"}`}>
                  <span aria-hidden className={`grid size-9 place-items-center rounded-full text-sm font-semibold ${on ? "bg-ink text-white" : "bg-ink/6"}`}>{initials(b.name)}</span>
                  {b.name}
                </button>
              );
            })}
            {!barbers.length && <p className="text-ink-soft">No staff at this location yet. Add them in the admin dashboard.</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-60">
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-soft" strokeWidth={1.75} />
            <Input type="search" aria-label="Search services and products" placeholder="Search" className="pl-11" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div role="group" aria-label="Category" className="flex max-w-full overflow-x-auto rounded-xl bg-ink/6 p-1">
            {[null, ...categories].map((c) => {
              const on = c === category && !q;
              return (
                <button key={c ?? "all"} type="button" aria-pressed={on} onClick={() => { setCategory(c); setSearch(""); }}
                  className={`min-h-10 whitespace-nowrap rounded-lg px-4 text-[15px] font-medium transition-colors ${on ? "bg-surface text-ink" : "text-ink-soft hover:text-ink"}`}>{c ?? "All"}</button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {shown.map((item) => {
            const n = inCheck(item);
            return (
              <button key={item.kind + item.id} type="button" onClick={() => add(item)}
                className={`relative flex min-h-28 flex-col justify-between gap-3 rounded-xl border bg-surface p-4 text-left transition active:scale-[0.98] ${n ? "border-ink" : "border-line hover:border-ink/40"}`}>
                <span className={`font-semibold leading-snug ${n ? "pr-7" : ""}`}>{item.name}</span>
                <span className="tabular-nums text-ink-soft">{formatIDR(item.priceIdr)}</span>
                {n > 0 && <span className="absolute right-3 top-3 grid size-6 place-items-center rounded-full bg-ink text-xs font-semibold text-white"><span className="sr-only">On the check: </span>{n}</span>}
              </button>
            );
          })}
          {!shown.length && <p className="col-span-full py-10 text-center text-ink-soft">Nothing found.</p>}
        </div>
      </section>

      <section id="check" aria-label="Check" className="flex min-h-0 flex-col border-line bg-surface max-lg:border-t lg:border-l">
        <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5">
          <div className="min-w-0">
            <h2 className="truncate text-xl font-semibold tracking-tight">{check.receiptNo ? `Check ${check.receiptNo}` : "New check"}</h2>
            {check.booking && <p className="text-sm text-ink-soft">{check.booking.label}</p>}
          </div>
          <Button variant="outline" className="min-h-11 max-w-44 px-3.5 text-sm" aria-label={check.client ? `Change client, now ${check.client.name}` : undefined} onClick={() => setDialog("client")}>
            {check.client ? <UserRound className="size-4 shrink-0" strokeWidth={1.75} /> : <UserRoundPlus className="size-4 shrink-0" strokeWidth={1.75} />}
            <span className="truncate">{check.client?.name ?? "Add client"}</span>
          </Button>
        </div>

        <ul className="min-h-24 flex-1 divide-y divide-line/70 overflow-y-auto px-5">
          {empty && (
            <li className="flex h-full min-h-40 flex-col items-center justify-center gap-3 text-center text-ink-soft">
              <Scissors aria-hidden className="size-7" strokeWidth={1.5} />Tap a service to start the check.
            </li>
          )}
          {check.lines.map((l) => (
            <li key={l.key} className="py-3">
              <div className="flex justify-between gap-3 font-medium">
                <span>{l.name}</span>
                <span className="shrink-0 tabular-nums">{formatIDR(l.unitPriceIdr * l.qty)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                {l.kind === "service" ? (
                  <Select aria-label={`Who did the ${l.name}`} value={l.staffId ?? ""} onChange={(e) => setLine(l.key, { staffId: e.target.value || null })}
                    aria-invalid={!l.staffId} className="min-h-11 w-40 border-ink/15 text-sm">
                    <option value="">Choose who</option>
                    {barbers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </Select>
                ) : <span className="text-sm text-ink-soft">Product</span>}
                <div className="flex items-center rounded-xl bg-ink/5">
                  <button type="button" aria-label={l.qty === 1 ? `Remove ${l.name}` : `One less ${l.name}`} className="grid size-11 place-items-center rounded-xl hover:bg-ink/10"
                    onClick={() => (l.qty === 1 ? patch({ lines: check.lines.filter((x) => x.key !== l.key) }) : setLine(l.key, { qty: l.qty - 1 }))}>
                    {l.qty === 1 ? <Trash2 className="size-4" strokeWidth={1.75} /> : <Minus className="size-4" strokeWidth={1.75} />}
                  </button>
                  <span className="w-6 text-center font-medium tabular-nums">{l.qty}</span>
                  <button type="button" aria-label={`One more ${l.name}`} className="grid size-11 place-items-center rounded-xl hover:bg-ink/10"
                    onClick={() => setLine(l.key, { qty: Math.min(99, l.qty + 1) })}><Plus className="size-4" strokeWidth={1.75} /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <div className="space-y-3 border-t border-line/70 p-5">
          {!empty && (
            <dl className="tabular-nums">
              <Row label="Subtotal" value={formatIDR(totals.subtotalIdr)} />
              <Row label={check.discount.type === "percent" ? `Discount ${check.discount.value}%` : "Discount"} value={totals.discountIdr ? `-${formatIDR(totals.discountIdr)}` : "Add"} onClick={() => setDialog("discount")} />
              {taxPct > 0 && <Row label={`${taxLabel} ${taxPct}%`} value={formatIDR(totals.taxIdr)} />}
              <Row label="Tip" value={totals.tipIdr ? formatIDR(totals.tipIdr) : "Add"} onClick={() => setDialog("tip")} />
            </dl>
          )}
          <p className="flex items-baseline justify-between"><span className="text-[15px] font-semibold">Total</span><span data-testid="total" className="text-3xl font-semibold tracking-tight tabular-nums">{formatIDR(totals.totalIdr)}</span></p>
          {missingBarber && <p className="text-sm font-medium text-danger">Choose who did each service.</p>}
          {dialog !== "pay" && <ErrorNote>{error}</ErrorNote>}
          <Button className="min-h-14 w-full text-lg" disabled={blocked || !drawerOpen} onClick={() => { setError(null); setDialog("pay"); }}>Take payment</Button>
          <div className="grid grid-cols-3 gap-2">
            <Button variant="outline" className="px-2 text-sm" disabled={blocked} onClick={() => save(true)}><Printer className="size-4" strokeWidth={1.75} />Print bill</Button>
            <Button variant="outline" className="px-2 text-sm" disabled={blocked} onClick={() => save(false)}><Clock className="size-4" strokeWidth={1.75} />Pay later</Button>
            <Button variant="outline" className="px-2 text-sm" disabled={empty || busy} onClick={() => setDialog("cancel")}><X className="size-4" strokeWidth={1.75} />Cancel</Button>
          </div>
        </div>
      </section>

      {!empty && (
        <a href="#check" className="sticky bottom-20 z-10 mx-3 flex min-h-14 items-center justify-between rounded-xl bg-ink px-5 text-lg font-semibold text-white lg:hidden">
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

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function Row({ label, value, onClick }: { label: string; value: string; onClick?: () => void }) {
  return (
    <div className="flex min-h-9 items-center justify-between text-[15px]">
      <dt className="text-ink-soft">{label}</dt>
      <dd>{onClick ? <button type="button" aria-label={`${label}: ${value}`} className="-mr-2 min-h-9 rounded-lg px-2 font-medium hover:bg-ink/5" onClick={onClick}>{value}</button> : value}</dd>
    </div>
  );
}

function Strip({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="mb-2.5 text-[15px] font-semibold">{title}</h2>
      <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 py-0.5 lg:-mx-6 lg:px-6">{children}</ul>
    </div>
  );
}

function StripCard({ top, name, note, ...rest }: { top: string; name: string; note: string; disabled: boolean; onClick: () => void }) {
  return (
    <li className="shrink-0">
      <button type="button" className={`${PANEL} w-44 p-4 text-left transition hover:border-ink/40`} {...rest}>
        <span className="block text-sm tabular-nums text-ink-soft">{top}</span>
        <span className="block truncate font-semibold">{name}</span>
        <span className="block truncate text-sm text-ink-soft">{note || "\u00a0"}</span>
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
