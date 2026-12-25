import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { ownerContext } from "@/features/admin/access";
import { saveLogin } from "@/features/admin/actions";
import { ModalForm } from "@/features/admin/modal-form";
import { Card, Check, Field, inputCls, PageHeader, statusLabel, Table } from "@/features/admin/ui";

export default async function Logins() {
  const ctx = await ownerContext();
  const rows = await db.select({ id: users.id, name: users.name, email: users.email, role: users.role, locationId: users.locationId, active: users.active }).from(users).orderBy(desc(users.active), asc(users.name));
  const fields = (u?: (typeof rows)[number]) => (
    <>
      {u && <input type="hidden" name="id" value={u.id} />}
      <Field label="Name"><input name="name" required className={inputCls} defaultValue={u?.name} /></Field>
      <Field label="Email"><input name="email" type="email" required autoComplete="off" className={inputCls} defaultValue={u?.email} /></Field>
      <Field label={u ? "New password" : "Password"} hint={u ? "Leave blank to keep the current one." : `At least ${MIN_PASSWORD_LENGTH} characters.`}><input name="password" type="password" autoComplete="new-password" required={!u} minLength={MIN_PASSWORD_LENGTH} className={inputCls} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Role"><select name="role" className={inputCls} defaultValue={u?.role ?? "cashier"}><option value="cashier">Cashier</option><option value="manager">Manager</option><option value="owner">Owner</option></select></Field>
        <Field label="Location"><select name="locationId" className={inputCls} defaultValue={u?.locationId ?? ""}><option value="">All locations</option>{ctx.all.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
      </div>
      <p className="text-sm text-ink-soft">Cashiers use the POS. Managers also see bookings, sales, shifts and set-up. Only owners see financials, logins and tax settings, always for every location.</p>
      <Check name="active" label="Can sign in" defaultChecked={u?.active ?? true} />
    </>
  );
  return (
    <>
      <PageHeader title="Logins" sub="Who can sign in to the POS and this admin."><ModalForm primary trigger="Add login" title="Add login" action={saveLogin}>{fields()}</ModalForm></PageHeader>
      <Card>
        <Table empty="No logins." cols={["Name", "Email", "Role", "Location", "Status", { label: "", right: true }]}
          rows={rows.map((u) => ({ key: u.id, cells: [u.name, u.email, statusLabel(u.role), ctx.all.find((l) => l.id === u.locationId)?.name ?? "All locations", u.active ? "Can sign in" : "Blocked", <ModalForm key="e" trigger="Edit" title={`Edit ${u.name}`} action={saveLogin}>{fields(u)}</ModalForm>] }))} />
      </Card>
    </>
  );
}
