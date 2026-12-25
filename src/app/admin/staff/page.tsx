import { asc, desc, eq, gt, inArray, and } from "drizzle-orm";
import { db } from "@/db";
import { staff, timeOff } from "@/db/schema";
import { adminContext } from "@/features/admin/access";
import { addTimeOff, deleteTimeOff, saveStaff } from "@/features/admin/actions";
import { fmtDateTime, today } from "@/features/admin/dates";
import { HoursFields, hoursSummary } from "@/features/admin/hours";
import { ModalForm } from "@/features/admin/modal-form";
import { Card, Check, Field, inputCls, PageHeader, Table } from "@/features/admin/ui";

export default async function StaffPage() {
  const ctx = await adminContext();
  const [rows, off] = await Promise.all([
    db.select().from(staff).where(inArray(staff.locationId, ctx.ids)).orderBy(desc(staff.active), asc(staff.locationId), asc(staff.name)),
    db.select({ off: timeOff, name: staff.name }).from(timeOff).innerJoin(staff, eq(staff.id, timeOff.staffId))
      .where(and(inArray(staff.locationId, ctx.ids), gt(timeOff.endsAt, new Date()))).orderBy(asc(timeOff.startsAt)),
  ]);
  const place = (id: string) => ctx.all.find((l) => l.id === id);
  const fields = (s?: (typeof rows)[number]) => (
    <>
      {s && <input type="hidden" name="id" value={s.id} />}
      <Field label="Name"><input name="name" required className={inputCls} defaultValue={s?.name} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Location"><select name="locationId" required className={inputCls} defaultValue={s?.locationId ?? ctx.ids[0]}>{ctx.allowed.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
        <Field label="Commission (%)" hint={ctx.isOwner ? "Paid on services" : "Only the owner can change this"}><input type="number" name="commissionPct" min={0} max={100} step={0.5} readOnly={!ctx.isOwner} className={inputCls} defaultValue={s?.commissionPct ?? 0} /></Field>
      </div>
      <Field label="Bio" hint="Shown on the website."><textarea name="bio" rows={2} className={inputCls} defaultValue={s?.bio ?? ""} /></Field>
      <Field label="Photo link"><input name="photoUrl" className={inputCls} placeholder="https://" defaultValue={s?.photoUrl ?? ""} /></Field>
      <Check name="sameHours" label="Works the studio’s opening hours (the hours below are then ignored)" defaultChecked={!s?.workingHours} />
      <HoursFields value={s?.workingHours ?? place(s?.locationId ?? ctx.ids[0])?.openingHours ?? {}} />
      <Check name="active" label="Takes bookings" defaultChecked={s?.active ?? true} />
    </>
  );
  const timeOffFields = (id: string) => (
    <>
      <input type="hidden" name="staffId" value={id} />
      <div className="grid grid-cols-2 gap-4">
        <Field label="From"><input type="date" name="fromDate" required className={inputCls} defaultValue={today()} /></Field>
        <Field label="Time"><input type="time" name="fromTime" required className={inputCls} defaultValue="00:00" /></Field>
        <Field label="Until"><input type="date" name="toDate" required className={inputCls} defaultValue={today()} /></Field>
        <Field label="Time"><input type="time" name="toTime" required className={inputCls} defaultValue="23:59" /></Field>
      </div>
      <Field label="Reason (optional)"><input name="reason" className={inputCls} /></Field>
      <p className="text-sm text-ink-soft">New bookings are blocked in this time. Bookings already made stay, so check the calendar.</p>
    </>
  );
  return (
    <>
      <PageHeader title="Staff" sub="The people clients can book. Logins for the POS and this admin are separate."><ModalForm primary trigger="Add staff" title="Add staff" action={saveStaff}>{fields()}</ModalForm></PageHeader>
      <Card>
        <Table empty="No staff yet." cols={["Name", "Location", "Hours", { label: "Commission", right: true }, "Status", { label: "", right: true }]}
          rows={rows.map((s) => ({ key: s.id, cells: [s.name, place(s.locationId)?.name ?? "", s.workingHours ? hoursSummary(s.workingHours) : "Studio hours", `${s.commissionPct}%`, s.active ? "Takes bookings" : "Inactive",
            <span key="a" className="inline-flex gap-2"><ModalForm trigger="Time off" title={`Time off for ${s.name}`} action={addTimeOff}>{timeOffFields(s.id)}</ModalForm><ModalForm trigger="Edit" title={`Edit ${s.name}`} action={saveStaff}>{fields(s)}</ModalForm></span>] }))} />
      </Card>
      <Card title="Upcoming time off" className="mt-4">
        <Table empty="Nobody has time off planned." cols={["Name", "From", "Until", "Reason", { label: "", right: true }]}
          rows={off.map(({ off: o, name }) => ({ key: o.id, cells: [name, fmtDateTime(o.startsAt), fmtDateTime(o.endsAt), o.reason ?? "–",
            <ModalForm key="d" trigger="Remove" title="Remove this time off?" submit="Remove" action={deleteTimeOff}><input type="hidden" name="id" value={o.id} /><p className="text-sm">{name} can be booked in this time again.</p></ModalForm>] }))} />
      </Card>
    </>
  );
}
