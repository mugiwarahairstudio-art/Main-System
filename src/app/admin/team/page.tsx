import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { locations, tills, users } from "@/db/schema";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { ownerContext } from "@/features/admin/access";
import { removeTill, saveLogin } from "@/features/admin/actions";
import { InlineForm, ModalForm } from "@/features/admin/modal-form";
import { btnGhost, Card, Check, Field, inputCls, PageHeader, statusLabel, Table } from "@/features/admin/ui";

export default async function Logins() {
  const ctx = await ownerContext();
  const rows = await db.select({ id: users.id, name: users.name, email: users.email, role: users.role, locationId: users.locationId, active: users.active, codeHash: users.codeHash }).from(users).orderBy(desc(users.active), asc(users.name));
  const devices = await db.select({ id: tills.id, name: tills.name, location: locations.name, by: users.name }).from(tills)
    .leftJoin(locations, eq(locations.id, tills.locationId)).leftJoin(users, eq(users.id, tills.approvedBy)).orderBy(desc(tills.createdAt));
  const fields = (u?: (typeof rows)[number]) => (
    <>
      {u && <input type="hidden" name="id" value={u.id} />}
      <Field label="Name"><input name="name" required className={inputCls} defaultValue={u?.name} /></Field>
      <Field label={u?.codeHash ? "New POS code" : "POS code"} hint={u?.codeHash ? "4 digits. Leave blank to keep the current one." : "4 digits. Opens the POS on approved devices, never the dashboard."}><input name="code" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} title="4 digits" autoComplete="off" className={inputCls} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Role"><select name="role" className={inputCls} defaultValue={u?.role ?? "cashier"}><option value="cashier">Cashier</option><option value="manager">Manager</option><option value="owner">Owner</option></select></Field>
        <Field label="Location"><select name="locationId" className={inputCls} defaultValue={u?.locationId ?? ""}><option value="">All locations</option>{ctx.all.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
      </div>
      <Field label="Email" hint="Needed for owners and managers. Staff who only use the POS can leave it empty."><input name="email" type="email" autoComplete="off" className={inputCls} defaultValue={u?.email ?? ""} /></Field>
      <Field label={u ? "New password" : "Password"} hint={u ? "Opens the dashboard. Leave blank to keep the current one." : `Opens the dashboard. At least ${MIN_PASSWORD_LENGTH} characters.`}><input name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} className={inputCls} /></Field>
      <p className="text-sm text-ink-soft">Cashiers use the POS. Managers also see bookings, sales, shifts and set-up. Only owners see financials, logins and tax settings, always for every location.</p>
      <Check name="active" label="Can sign in" defaultChecked={u?.active ?? true} />
    </>
  );
  return (
    <>
      <PageHeader title="Logins" sub="Who can sign in to the POS and this admin."><ModalForm primary trigger="Add login" title="Add login" action={saveLogin}>{fields()}</ModalForm></PageHeader>
      <Card>
        <Table empty="No logins." cols={["Name", "Email", "POS code", "Role", "Location", "Status", { label: "", right: true }]}
          rows={rows.map((u) => ({ key: u.id, cells: [u.name, u.email ?? "–", u.codeHash ? "Set" : "Not set", statusLabel(u.role), ctx.all.find((l) => l.id === u.locationId)?.name ?? "All locations", u.active ? "Can sign in" : "Blocked", <ModalForm key="e" trigger="Edit" title={`Edit ${u.name}`} action={saveLogin}>{fields(u)}</ModalForm>] }))} />
      </Card>
      <Card title="Devices approved for the POS" className="mt-6" action={<Link href="/login/till" prefetch={false} className={btnGhost}>Approve this device</Link>}>
        <Table empty="No devices yet. Staff codes work only on devices you approve." cols={["Name", "Location", "Approved by", { label: "", right: true }]}
          rows={devices.map((d) => ({ key: d.id, cells: [d.name, d.location ?? "–", d.by ?? "–", <InlineForm key="r" action={removeTill}><input type="hidden" name="id" value={d.id} /><button className={btnGhost}>Remove</button></InlineForm>] }))} />
      </Card>
    </>
  );
}
