import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { shifts, users } from "@/db/schema";
import { formatIDR } from "@/lib/money";
import { adminContext } from "@/features/admin/access";
import { fmtDateTime } from "@/features/admin/dates";
import { PAGE_SIZE, pageOf, Pager } from "@/features/admin/pager";
import { Card, PageHeader, Table } from "@/features/admin/ui";

export default async function Shifts({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const ctx = await adminContext();
  const page = pageOf((await searchParams).page);
  const rows = await db.select({ s: shifts, by: users.name }).from(shifts).leftJoin(users, eq(users.id, shifts.openedBy))
    .where(inArray(shifts.locationId, ctx.ids)).orderBy(desc(shifts.openedAt)).limit(PAGE_SIZE + 1).offset((page - 1) * PAGE_SIZE);
  return (
    <>
      <PageHeader title="Shifts" sub="Cash drawer checks. Shifts are opened and closed in the POS." />
      <Card>
        <Table empty="No shifts yet." cols={["Opened", "Closed", "Location", "Opened by", { label: "Float", right: true }, { label: "Expected", right: true }, { label: "Counted", right: true }, { label: "Difference", right: true }]}
          rows={rows.slice(0, PAGE_SIZE).map(({ s, by }) => {
            const diff = s.countedCashIdr !== null && s.expectedCashIdr !== null ? s.countedCashIdr - s.expectedCashIdr : null;
            return { key: s.id, cells: [fmtDateTime(s.openedAt), s.closedAt ? fmtDateTime(s.closedAt) : "Still open", ctx.all.find((l) => l.id === s.locationId)?.name ?? "", by ?? "–", formatIDR(s.openingCashIdr),
              s.expectedCashIdr === null ? "–" : formatIDR(s.expectedCashIdr), s.countedCashIdr === null ? "–" : formatIDR(s.countedCashIdr),
              diff === null ? "–" : diff === 0 ? "Matches" : <span key="d" className="font-medium text-danger">{formatIDR(Math.abs(diff))} {diff < 0 ? "short" : "over"}</span>] };
          })} />
        <Pager base="/admin/shifts" params={{}} page={page} more={rows.length > PAGE_SIZE} />
      </Card>
    </>
  );
}
