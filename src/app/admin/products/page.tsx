import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { products } from "@/db/schema";
import { formatIDR } from "@/lib/money";
import { adminContext } from "@/features/admin/access";
import { saveProduct } from "@/features/admin/actions";
import { ModalForm } from "@/features/admin/modal-form";
import { Card, Check, Field, inputCls, PageHeader, Table } from "@/features/admin/ui";

export default async function Products() {
  await adminContext();
  const rows = await db.select().from(products).orderBy(desc(products.active), asc(products.name));
  const fields = (p?: (typeof rows)[number]) => (
    <>
      {p && <input type="hidden" name="id" value={p.id} />}
      <Field label="Name"><input name="name" required className={inputCls} defaultValue={p?.name} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Price (Rp)"><input name="priceIdr" required inputMode="numeric" className={inputCls} defaultValue={p?.priceIdr} /></Field>
        <Field label="Code (SKU)"><input name="sku" className={inputCls} defaultValue={p?.sku ?? ""} /></Field>
      </div>
      <Check name="active" label="On sale in the POS" defaultChecked={p?.active ?? true} />
    </>
  );
  return (
    <>
      <PageHeader title="Products" sub="Items sold at the register, such as pomade or shampoo. Stock is not counted yet."><ModalForm primary trigger="Add product" title="Add product" action={saveProduct}>{fields()}</ModalForm></PageHeader>
      <Card>
        <Table empty="No products yet." cols={["Product", "Code", { label: "Price", right: true }, "Status", { label: "", right: true }]}
          rows={rows.map((p) => ({ key: p.id, cells: [p.name, p.sku ?? "–", formatIDR(p.priceIdr), p.active ? "On sale" : "Hidden", <ModalForm key="e" trigger="Edit" title={`Edit ${p.name}`} action={saveProduct}>{fields(p)}</ModalForm>] }))} />
      </Card>
    </>
  );
}
