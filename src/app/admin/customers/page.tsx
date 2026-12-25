import Form from "next/form";
import { asc, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { formatIDR } from "@/lib/money";
import { adminContext } from "@/features/admin/access";
import { saveCustomer } from "@/features/admin/actions";
import { fmtDay } from "@/features/admin/dates";
import { ModalForm } from "@/features/admin/modal-form";
import { like, PAGE_SIZE, pageOf, Pager } from "@/features/admin/pager";
import { customerSpend } from "@/features/admin/queries";
import { btnGhost, Card, Field, inputCls, PageHeader, Table } from "@/features/admin/ui";

export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const ctx = await adminContext();
  const { q, page: p } = await searchParams;
  const page = pageOf(p);
  const found = await db.select().from(customers)
    .where(q?.trim() ? or(ilike(customers.name, like(q)), ilike(customers.phone, like(q)), ilike(customers.email, like(q))) : undefined)
    .orderBy(asc(customers.name), asc(customers.id)).limit(PAGE_SIZE + 1).offset((page - 1) * PAGE_SIZE);
  const rows = found.slice(0, PAGE_SIZE);
  const spend = await customerSpend(rows.map((c) => c.id), ctx.ids);
  const fields = (c?: (typeof rows)[number]) => (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <Field label="Name"><input name="name" required className={inputCls} defaultValue={c?.name} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Phone or WhatsApp"><input name="phone" className={inputCls} defaultValue={c?.phone ?? ""} /></Field>
        <Field label="Email"><input name="email" type="email" className={inputCls} defaultValue={c?.email ?? ""} /></Field>
      </div>
      <Field label="Notes"><textarea name="notes" rows={3} className={inputCls} defaultValue={c?.notes ?? ""} /></Field>
    </>
  );
  return (
    <>
      <PageHeader title="Customers" sub={`Visits and spend cover ${ctx.selected?.name ?? "all locations"}.`}><ModalForm primary trigger="Add customer" title="Add customer" action={saveCustomer}>{fields()}</ModalForm></PageHeader>
      <Form action="/admin/customers" className="mb-4 flex max-w-md gap-2"><input name="q" aria-label="Search customers" defaultValue={q} placeholder="Name, phone or email" className={inputCls} /><button className={btnGhost}>Search</button></Form>
      <Card>
        <Table empty="No customers match." cols={["Name", "Phone", "Email", "Last visit", { label: "Visits", right: true }, { label: "Spent", right: true }, { label: "", right: true }]}
          rows={rows.map((c) => {
            const s = spend.find((x) => x.customerId === c.id);
            return { key: c.id, cells: [c.name, c.phone ?? "–", c.email ?? "–", s ? fmtDay(s.last, { day: "numeric", month: "short", year: "numeric" }) : "–", s?.visits ?? 0, formatIDR(s?.spent ?? 0), <ModalForm key="e" trigger="Edit" title={`Edit ${c.name}`} action={saveCustomer}>{fields(c)}</ModalForm>] };
          })} />
        <Pager base="/admin/customers" params={{ q }} page={page} more={found.length > PAGE_SIZE} />
      </Card>
    </>
  );
}
