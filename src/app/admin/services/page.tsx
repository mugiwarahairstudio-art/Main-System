import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { services } from "@/db/schema";
import { formatIDR } from "@/lib/money";
import { adminContext } from "@/features/admin/access";
import { saveService } from "@/features/admin/actions";
import { ModalForm } from "@/features/admin/modal-form";
import { Card, Check, Field, inputCls, PageHeader, Table } from "@/features/admin/ui";

export default async function Services() {
  await adminContext();
  const rows = await db.select().from(services).orderBy(desc(services.active), asc(services.category), asc(services.name));
  const categories = [...new Set(rows.map((r) => r.category).filter(Boolean))] as string[];
  const fields = (s?: (typeof rows)[number]) => (
    <>
      {s && <input type="hidden" name="id" value={s.id} />}
      <Field label="Name"><input name="name" required className={inputCls} defaultValue={s?.name} /></Field>
      <Field label="Category"><input name="category" list="service-categories" className={inputCls} defaultValue={s?.category ?? ""} /><datalist id="service-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Price (Rp)"><input name="priceIdr" required inputMode="numeric" className={inputCls} defaultValue={s?.priceIdr} /></Field>
        <Field label="Duration (minutes)"><input type="number" name="durationMin" required min={5} max={600} step={5} className={inputCls} defaultValue={s?.durationMin ?? 45} /></Field>
      </div>
      <Field label="Description" hint="Clients see this on the website."><textarea name="description" rows={3} className={inputCls} defaultValue={s?.description ?? ""} /></Field>
      <Check name="active" label="Offered to clients and in the POS" defaultChecked={s?.active ?? true} />
    </>
  );
  return (
    <>
      <PageHeader title="Services" sub="One price list for both locations. A new price applies to new bookings and sales only."><ModalForm primary trigger="Add service" title="Add service" action={saveService}>{fields()}</ModalForm></PageHeader>
      <Card>
        <Table empty="No services yet." cols={["Service", "Category", { label: "Minutes", right: true }, { label: "Price", right: true }, "Status", { label: "", right: true }]}
          rows={rows.map((s) => ({ key: s.id, cells: [s.name, s.category ?? "–", s.durationMin, formatIDR(s.priceIdr), s.active ? "Offered" : "Hidden", <ModalForm key="e" trigger="Edit" title={`Edit ${s.name}`} action={saveService}>{fields(s)}</ModalForm>] }))} />
      </Card>
    </>
  );
}
