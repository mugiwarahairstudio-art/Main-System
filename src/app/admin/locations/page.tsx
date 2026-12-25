import { ownerContext } from "@/features/admin/access";
import { saveLocation } from "@/features/admin/actions";
import { HoursFields, hoursSummary } from "@/features/admin/hours";
import { ModalForm } from "@/features/admin/modal-form";
import { Card, Check, Field, inputCls, PageHeader } from "@/features/admin/ui";

export default async function Locations() {
  const { all } = await ownerContext();
  const fields = (l?: (typeof all)[number]) => (
    <>
      {l && <input type="hidden" name="id" value={l.id} />}
      <Field label="Name"><input name="name" required className={inputCls} defaultValue={l?.name} /></Field>
      <Field label="Address"><textarea name="address" rows={2} className={inputCls} defaultValue={l?.address ?? ""} /></Field>
      <Field label="Phone or WhatsApp"><input name="phone" className={inputCls} defaultValue={l?.phone ?? ""} /></Field>
      <Field label="Google Maps link"><input name="mapsUrl" type="url" placeholder="https://" className={inputCls} defaultValue={l?.mapsUrl ?? ""} /></Field>
      <Field label="Receipt prefix" hint="Goes before each receipt number, such as U1-."><input name="receiptPrefix" maxLength={10} className={inputCls} defaultValue={l?.receiptPrefix ?? ""} /></Field>
      <HoursFields value={l?.openingHours ?? {}} />
      <Check name="active" label="Open for bookings" defaultChecked={l?.active ?? true} />
    </>
  );
  return (
    <>
      <PageHeader title="Locations" sub="Clients see these details on the website and choose between them when they book."><ModalForm primary trigger="Add location" title="Add location" action={saveLocation}>{fields()}</ModalForm></PageHeader>
      <div className="grid gap-4 lg:grid-cols-2">
        {all.map((l) => (
          <Card key={l.id} title={l.name} action={<ModalForm trigger="Edit" title={`Edit ${l.name}`} action={saveLocation}>{fields(l)}</ModalForm>}>
            <dl className="space-y-2 text-sm">
              {[["Address", l.address], ["Phone", l.phone], ["Map", l.mapsUrl], ["Hours", hoursSummary(l.openingHours)], ["Status", l.active ? "Open for bookings" : "Hidden"]].map(([k, v]) => (
                <div key={k} className="flex gap-3"><dt className="w-20 shrink-0 text-ink-soft">{k}</dt><dd className={`min-w-0 break-words ${v ? "" : "text-danger"}`}>{v ?? "Not filled in yet"}</dd></div>
              ))}
            </dl>
          </Card>
        ))}
      </div>
    </>
  );
}
