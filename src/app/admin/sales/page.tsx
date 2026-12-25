import Form from "next/form";
import Link from "next/link";
import { and, desc, eq, gte, ilike, inArray, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { customers, sales } from "@/db/schema";
import { formatIDR } from "@/lib/money";
import { adminContext } from "@/features/admin/access";
import { addDays, dayStart, fmtDateTime, isDayKey } from "@/features/admin/dates";
import { like, PAGE_SIZE, pageOf, Pager } from "@/features/admin/pager";
import { Badge, btnGhost, Card, inputCls, PageHeader, statusLabel, Table } from "@/features/admin/ui";

const STATUSES = ["open", "paid", "refunded", "void"] as const;

export default async function Sales({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; from?: string; to?: string; page?: string }> }) {
  const ctx = await adminContext();
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === sp.status);
  const page = pageOf(sp.page);
  const when = sql`coalesce(${sales.paidAt}, ${sales.createdAt})`;
  const rows = await db.select({ sale: sales, customer: customers.name }).from(sales).leftJoin(customers, eq(customers.id, sales.customerId))
    .where(and(
      inArray(sales.locationId, ctx.ids),
      status && eq(sales.status, status),
      sp.q?.trim() ? or(ilike(sales.receiptNo, like(sp.q)), ilike(customers.name, like(sp.q))) : undefined,
      isDayKey(sp.from) ? gte(when, dayStart(sp.from).toISOString()) : undefined,
      isDayKey(sp.to) ? lt(when, dayStart(addDays(sp.to, 1)).toISOString()) : undefined,
    ))
    .orderBy(desc(when), desc(sales.id)).limit(PAGE_SIZE + 1).offset((page - 1) * PAGE_SIZE);
  return (
    <>
      <PageHeader title="Sales" sub="Every check from the POS and from imported data." />
      <Form action="/admin/sales" className="mb-4 flex flex-wrap items-end gap-2">
        <input name="q" aria-label="Search" defaultValue={sp.q} placeholder="Receipt or customer" className={`${inputCls} sm:max-w-56`} />
        <select name="status" aria-label="Status" defaultValue={status ?? ""} className={`${inputCls} sm:max-w-40`}><option value="">Any status</option>{STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select>
        <input type="date" name="from" aria-label="From" defaultValue={sp.from} className={`${inputCls} max-w-40`} />
        <input type="date" name="to" aria-label="To" defaultValue={sp.to} className={`${inputCls} max-w-40`} />
        <button className={btnGhost}>Search</button>
      </Form>
      <Card>
        <Table empty="No sales match." cols={["Receipt", "Date", "Location", "Customer", "Status", { label: "Total", right: true }]}
          rows={rows.slice(0, PAGE_SIZE).map(({ sale: s, customer }) => ({ key: s.id, cells: [
            <Link key="r" className="font-medium underline" href={`/admin/sales/${s.id}`}>{s.receiptNo}</Link>, fmtDateTime(s.paidAt ?? s.createdAt),
            ctx.all.find((l) => l.id === s.locationId)?.name ?? "", customer ?? "Walk-in", <Badge key="s" status={s.status} />, formatIDR(s.totalIdr)] }))} />
        <Pager base="/admin/sales" params={{ q: sp.q, status, from: sp.from, to: sp.to }} page={page} more={rows.length > PAGE_SIZE} />
      </Card>
    </>
  );
}
