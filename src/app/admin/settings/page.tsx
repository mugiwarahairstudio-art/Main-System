import { getSettings } from "@/lib/settings";
import { ownerContext } from "@/features/admin/access";
import { saveSettings } from "@/features/admin/actions";
import { InlineForm } from "@/features/admin/modal-form";
import { btn, Card, Field, inputCls, PageHeader } from "@/features/admin/ui";

export default async function SettingsPage() {
  await ownerContext();
  const s = await getSettings();
  return (
    <>
      <PageHeader title="Tax and receipts" sub="Applies to new sales at both locations." />
      <Card className="max-w-xl">
        <InlineForm action={saveSettings} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Tax rate (%)" hint="Added after discounts. Keep 0 for no tax."><input type="number" name="taxRatePct" min={0} max={100} step={0.01} required className={inputCls} defaultValue={s.taxRatePct} /></Field>
            <Field label="Tax name on receipts"><input name="taxLabel" required className={inputCls} defaultValue={s.taxLabel} /></Field>
          </div>
          <Field label="Receipt header"><textarea name="receiptHeader" rows={3} className={inputCls} defaultValue={s.receiptHeader} /></Field>
          <Field label="Receipt footer"><textarea name="receiptFooter" rows={3} className={inputCls} defaultValue={s.receiptFooter} /></Field>
          <button className={btn}>Save</button>
        </InlineForm>
      </Card>
    </>
  );
}
