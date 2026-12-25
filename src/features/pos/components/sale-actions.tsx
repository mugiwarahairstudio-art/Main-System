"use client";

import { useState, useTransition } from "react";
import { formatIDR } from "@/lib/money";
import { refundSaleAction } from "../actions";
import { Button } from "@/components/ui";
import { ErrorNote, Modal } from "./ui";

export function RefundButton({ saleId, receiptNo, totalIdr, allCash }: { saleId: string; receiptNo: string; totalIdr: number; allCash: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const refund = (how: "original" | "cash") =>
    start(async () => {
      try {
        const res = await refundSaleAction(saleId, how);
        if (res.ok) setOpen(false);
        else setError(res.error);
      } catch {
        setError("Could not reach the server. Reload the page to see whether the refund went through.");
      }
    });
  return (
    <>
      <Button variant="ghost" onClick={() => { setError(null); setOpen(true); }}>Refund this sale</Button>
      {open && (
        <Modal title={`Refund ${receiptNo}?`} onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <p>The full {formatIDR(totalIdr)} is recorded as refunded and no longer counts as income. This can&apos;t be undone.</p>
            {!allCash && <p>A card, QRIS or transfer refund also has to be done on the card machine or in the bank app.</p>}
            <ErrorNote>{error}</ErrorNote>
            <div className="flex flex-col gap-2 sm:flex-row">
              {!allCash && <Button variant="danger" className="flex-1" disabled={busy} onClick={() => refund("original")}>Refund the way they paid</Button>}
              <Button variant="danger" className="flex-1" disabled={busy} onClick={() => refund("cash")}>Refund in cash</Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
