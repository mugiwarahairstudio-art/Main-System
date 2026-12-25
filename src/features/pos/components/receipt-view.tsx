"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatIDR } from "@/lib/money";
import { SITE } from "@/content/site";
import type { Settings } from "@/lib/settings";
import type { Receipt } from "../queries";
import { METHOD_LABEL } from "../schemas";
import { Button } from "./ui";

const KEY = "pos-paper";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
/** The paper width is a property of the till's printer, so it is remembered on the device. */
function usePaper(): [58 | 80, (w: 58 | 80) => void] {
  const paper = useSyncExternalStore(subscribe, () => (localStorage.getItem(KEY) === "58" ? 58 : 80), () => 80 as const);
  return [paper, (w) => { localStorage.setItem(KEY, String(w)); listeners.forEach((l) => l()); }];
}

/** Printable width in mm: thermal heads can't reach the edges of the roll. */
const PRINTABLE = { 58: 48, 80: 72 };
const PX_PER_MM = 96 / 25.4;

export function ReceiptView({ receipt, settings }: { receipt: Receipt; settings: Settings }) {
  const [paper, setPaper] = usePaper();
  const ref = useRef<HTMLDivElement>(null);
  const [heightMm, setHeightMm] = useState(200);

  // Browsers need a real page height ("auto" is ignored), so the page is cut to the receipt's length.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (el.offsetHeight) setHeightMm(Math.max(paper, Math.ceil(el.offsetHeight / PX_PER_MM) + 6));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [paper]);

  const { sale, location } = receipt;
  const cash = receipt.payments.find((p) => p.method === "cash" && p.amountIdr > 0 && p.tenderedIdr !== null);
  const change = cash ? cash.tenderedIdr! - cash.amountIdr : 0;
  const banner = { open: "BILL - NOT PAID YET", void: "CANCELLED", refunded: "REFUNDED", paid: null }[sale.status];

  return (
    <div>
      <style>{`@media print {
        @page { size: ${paper}mm ${heightMm}mm; margin: 0; }
        html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; min-height: 0 !important; height: auto !important; }
        .pos-receipt { margin: 0 auto !important; padding: 2mm 0 !important; border: 0 !important; box-shadow: none !important; outline: 0 !important; }
      }`}</style>

      <div className="mb-4 flex flex-wrap items-center justify-center gap-2 print:hidden">
        <Button onClick={() => window.print()} className="min-h-14 px-8 text-lg">{sale.status === "open" ? "Print bill" : "Print receipt"}</Button>
        <div role="group" aria-label="Paper width" className="flex rounded-xl bg-ink/6 p-1">
          {([58, 80] as const).map((w) => (
            <button key={w} type="button" aria-pressed={w === paper} onClick={() => setPaper(w)}
              className={`min-h-12 rounded-lg px-4 font-medium ${w === paper ? "bg-surface text-ink" : "text-ink-soft hover:text-ink"}`}>{w} mm</button>
          ))}
        </div>
      </div>

      <div ref={ref} className="pos-receipt mx-auto box-border rounded-sm bg-white py-4 ring-1 ring-ink/6 outline-8 outline-white font-mono text-black"
        style={{ width: `${PRINTABLE[paper]}mm`, fontSize: paper === 58 ? 11 : 13, lineHeight: 1.4 }}>
        <div className="text-center">
          <p className="font-bold" style={{ fontSize: "1.25em" }}>{SITE.name}</p>
          <p>{location.name}</p>
          {location.address && <p>{location.address}</p>}
          {location.phone && <p>{location.phone}</p>}
          {settings.receiptHeader && <p className="whitespace-pre-line">{settings.receiptHeader}</p>}
        </div>
        {banner && <p className="my-2 border-y-2 border-black py-1 text-center font-bold">{banner}</p>}
        <Rule />
        <Pair a={sale.receiptNo} b="" />
        <p>{receipt.at}</p>
        {receipt.client && <p>Client: {receipt.client}</p>}
        {receipt.cashier && <p>Served by: {receipt.cashier}</p>}
        <Rule />
        {receipt.items.map((i) => (
          <div key={i.id} className="mb-1">
            <p className="break-words">{i.name}{i.barber ? ` (${i.barber})` : ""}</p>
            <Pair a={`${i.qty} x ${formatIDR(i.unitPriceIdr)}`} b={formatIDR(i.totalIdr)} />
          </div>
        ))}
        <Rule />
        {sale.subtotalIdr !== sale.totalIdr && <Pair a="Subtotal" b={formatIDR(sale.subtotalIdr)} />}
        {sale.discountIdr > 0 && <Pair a="Discount" b={`-${formatIDR(sale.discountIdr)}`} />}
        {sale.taxIdr > 0 && <Pair a={settings.taxLabel} b={formatIDR(sale.taxIdr)} />}
        {sale.tipIdr > 0 && <Pair a="Tip" b={formatIDR(sale.tipIdr)} />}
        <div className="font-bold" style={{ fontSize: "1.2em" }}><Pair a="TOTAL" b={formatIDR(sale.totalIdr)} /></div>
        {receipt.payments.length > 0 && <Rule />}
        {receipt.payments.map((p) => (
          <div key={p.id}>
            <Pair a={p.amountIdr < 0 ? `Refund ${METHOD_LABEL[p.method]}` : METHOD_LABEL[p.method]} b={formatIDR(p.tenderedIdr ?? p.amountIdr)} />
            {p.amountIdr > 0 && p.reference && <p>Ref: {p.reference}</p>}
          </div>
        ))}
        {change > 0 && <Pair a="Change" b={formatIDR(change)} />}
        <Rule />
        <p className="whitespace-pre-line text-center">{sale.status === "open" ? "Please pay at the counter" : settings.receiptFooter}</p>
      </div>
    </div>
  );
}

function Rule() {
  return <div className="my-2 border-t border-dashed border-black" />;
}
function Pair({ a, b }: { a: string; b: string }) {
  return <div className="flex justify-between gap-2"><span>{a}</span><span className="whitespace-nowrap text-right">{b}</span></div>;
}
