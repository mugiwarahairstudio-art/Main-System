import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ReceiptView } from "@/features/pos/components/receipt-view";
import { RefundButton } from "@/features/pos/components/sale-actions";
import { getPosContext } from "@/features/pos/context";
import { posButton } from "@/features/pos/look";
import { getReceipt } from "@/features/pos/queries";
import { formatIDR } from "@/lib/money";
import { getSettings } from "@/lib/settings";

type Params = Promise<{ id: string }>;

export default function ReceiptPage({ params }: { params: Params }) {
  return <Suspense fallback={<p className="p-6 text-ink-soft">Loading…</p>}><Content params={params} /></Suspense>;
}

async function Content({ params }: { params: Params }) {
  const { location, canRefund } = await getPosContext();
  if (!location) return null;
  const { id } = await params;
  const receipt = z.uuid().safeParse(id).success ? await getReceipt(location.id, id) : null;
  if (!receipt) notFound();
  const { sale } = receipt;
  const change = receipt.payments.reduce((s, p) => s + (p.amountIdr > 0 && p.tenderedIdr !== null ? p.tenderedIdr - p.amountIdr : 0), 0);
  return (
    <div className="p-4 lg:p-8 print:p-0">
      {sale.status === "paid" && (
        <div className="mb-4 text-center print:hidden">
          <h1 className="text-2xl font-semibold tracking-tight">Paid {formatIDR(sale.totalIdr)}</h1>
          {change > 0 && <p className="mt-1 text-xl">Change given: <strong className="tabular-nums">{formatIDR(change)}</strong></p>}
        </div>
      )}
      <ReceiptView receipt={receipt} settings={await getSettings()} />
      <div className="mt-6 flex flex-wrap items-center justify-center gap-4 print:hidden">
        <Link href="/pos" className={posButton("outline", "min-h-14 px-8 text-lg")}>Back to register</Link>
        {canRefund && sale.status === "paid" && (
          <RefundButton saleId={sale.id} receiptNo={sale.receiptNo} totalIdr={sale.totalIdr} allCash={receipt.payments.every((p) => p.method === "cash")} />
        )}
      </div>
    </div>
  );
}
