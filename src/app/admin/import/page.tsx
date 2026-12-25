import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { PageHeader } from "@/components/ui";
import { db } from "@/db";
import { locations } from "@/db/schema";
import { ImportHistory } from "@/features/import/import-history";
import { ImportScreen } from "@/features/import/import-screen";
import { listImports } from "@/features/import/run";
import { requireRole } from "@/lib/auth";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Import" };

export default async function ImportPage() {
  await requireRole("owner");
  const [places, history] = await Promise.all([
    db.select({ id: locations.id, name: locations.name }).from(locations).orderBy(asc(locations.name)),
    listImports(),
  ]);
  return (
    <>
      <PageHeader title="Import from your old POS" />
      <ImportScreen locations={places} />
      <ImportHistory batches={history.map((b) => ({ ...b, createdAt: formatDateTime(b.createdAt) }))} />
    </>
  );
}
