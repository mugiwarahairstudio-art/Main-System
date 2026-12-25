import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { customers, payments, saleItems, sales, staff, users } from "@/db/schema";
import { formatIDR } from "@/lib/money";
import { adminContext } from "@/features/admin/access";
import { refundSale, voidSale } from "@/features/admin/actions";
import { fmtDateTime } from "@/features/admin/dates";
import { ModalForm } from "@/features/admin/modal-form";
import { Badge, Card, Field, inputCls, PageHeader, Table } from "@/features/admin/ui";

export default async function Sale({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await adminContext();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const [row] = await db.select({ sale: sales, customer: customers.name, cashier: users.name }).from(sales)
    .leftJoin(customers, eq(customers.id, sales.customerId)).leftJoin(users, eq(users.id, sales.cashierId)).where(eq(sales.id, id.data));
  const place = ctx.allowed.find((l) => l.id === row?.sale.locationId);
  if (!row || !place) notFound();
  const s = row.sale;
  const [items, paid] = await Promise.all([
    db.select({ item: saleItems, staff: staff.name }).from(saleItems).leftJoin(staff, eq(staff.id, saleItems.staffId)).where(eq(saleItems.saleId, s.id)).orderBy(asc(saleItems.createdAt)),
    db.select().from(payments).where(eq(payments.saleId, s.id)).orderBy(asc(payments.paidAt)),
  ]);
  const line = (l: string, v: number) => <div className="flex justify-between py-1"><dt>{l}</dt><dd className="tabular-nums">{formatIDR(v)}</dd></div>;
  return (
    <>
      <Link href="/admin/sales" className="text-sm underline">All sales</Link>
      <PageHeader title={`Receipt ${s.receiptNo}`} sub={<><Badge status={s.status} /> {fmtDateTime(s.paidAt ?? s.createdAt)}, {place.name}</>}>
        {s.status === "paid" && (
          <ModalForm trigger="Refund" title={`Refund ${formatIDR(s.totalIdr)}?`} submit="Refund the whole sale" action={refundSale}>
            <input type="hidden" name="id" value={s.id} />
            <p className="text-sm">This records a refund of every payment and takes the sale out of revenue. It cannot be undone. It does not move money, so return it to the client yourself.</p>
            <Field label="Reason"><input name="reason" required maxLength={200} className={inputCls} /></Field>
          </ModalForm>
        )}
        {s.status === "open" && (
          <ModalForm trigger="Void check" title="Void this open check?" submit="Void" action={voidSale}><input type="hidden" name="id" value={s.id} /><p className="text-sm">The check stays in the list, marked as void.</p></ModalForm>
        )}
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Items" className="lg:col-span-2">
          <Table empty="This sale has no item details." cols={["Item", "Stylist", { label: "Qty", right: true }, { label: "Price", right: true }, { label: "Total", right: true }]}
            rows={items.map(({ item: i, staff: who }) => ({ key: i.id, cells: [i.name, who ?? "–", i.qty, formatIDR(i.unitPriceIdr), formatIDR(i.totalIdr)] }))} />
          <dl className="ml-auto mt-4 max-w-64 text-sm">
            {line("Subtotal", s.subtotalIdr)}{s.discountIdr !== 0 && line("Discount", -s.discountIdr)}{s.taxIdr !== 0 && line("Tax", s.taxIdr)}{s.tipIdr !== 0 && line("Tip", s.tipIdr)}
            <div className="flex justify-between border-t border-line pt-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatIDR(s.totalIdr)}</dd></div>
          </dl>
        </Card>
        <Card title="Payments">
          <Table empty="Nothing paid yet." cols={["Method", "When", { label: "Amount", right: true }]}
            rows={paid.map((p) => ({ key: p.id, cells: [<span key="m">{p.method === "qris" ? "QRIS" : p.method.charAt(0).toUpperCase() + p.method.slice(1)}{p.reference && <span className="block text-xs text-ink-soft">{p.reference}</span>}</span>, fmtDateTime(p.paidAt), formatIDR(p.amountIdr)] }))} />
          <p className="mt-4 text-sm text-ink-soft">Customer: {row.customer ?? "Walk-in"}<br />Cashier: {row.cashier ?? "Not recorded"}</p>
        </Card>
      </div>
    </>
  );
}
