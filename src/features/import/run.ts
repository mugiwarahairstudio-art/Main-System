import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, isNotNull, isNull, notExists, sql } from "drizzle-orm";
import type { AnyPgColumn, AnyPgTable } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "@/db";
import { bookings, bookingServices, customers, importBatches, locations, payments, products, saleItems, sales, services, staff } from "@/db/schema";
import { IMPORT_KINDS, KIND_INFO, type ImportKind, type ImportResult, type Mapping, type PreviewRow } from "./fields";
import { buildPlan, matchLocation, type Existing, type Plan, type RecordFor } from "./plan";
import { ImportFileError, readImportFile } from "./read-file";
import { dataRows, findHeaderRow, suggestMapping } from "./table";
import { detectDateOrder, nameKey, text } from "./values";

export const optionsSchema = z.object({
  kind: z.enum(IMPORT_KINDS),
  sheet: z.string().max(200).nullish(),
  mapping: z.record(z.string(), z.number().int().min(0).max(1000).nullable()).nullish(),
  dateOrder: z.enum(["dmy", "mdy"]).nullish(),
  locationId: z.uuid().nullish(),
  locationMap: z.record(z.string(), z.string()).default({}),
  defaultDurationMin: z.number().int().min(5).max(600).default(45),
  updateExisting: z.boolean().default(false),
});
export type ImportOptions = z.input<typeof optionsSchema>;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const hasWarning = (row: PreviewRow) => (row.action === "create" || row.action === "update") && row.messages.length > 0;

/** Rows sent back to the screen, and problems kept with the import's history. */
const LOCK = sql`select pg_advisory_xact_lock(7240125)`;
const SHOWN_ROWS = 200;
const KEPT_PROBLEMS = 500;

async function loadExisting(tx: Tx, kind: ImportKind): Promise<Existing> {
  const forSales = kind === "sales";
  return {
    locations: await tx.select({ id: locations.id, name: locations.name, slug: locations.slug }).from(locations),
    services: forSales || kind === "services" ? await tx.select({ id: services.id, name: services.name, priceIdr: services.priceIdr }).from(services) : [],
    products: forSales || kind === "products" ? await tx.select({ id: products.id, name: products.name, sku: products.sku, priceIdr: products.priceIdr }).from(products) : [],
    staff: forSales || kind === "staff" ? await tx.select({ id: staff.id, name: staff.name, locationId: staff.locationId }).from(staff) : [],
    customers:
      forSales || kind === "customers"
        ? await tx
            .select({ id: customers.id, name: customers.name, phone: customers.phone, email: customers.email, externalId: customers.externalId })
            .from(customers)
            .orderBy(customers.createdAt, customers.id)
        : [],
    sales: forSales
      ? await tx.select({ locationId: sales.locationId, externalId: sales.externalId, paidAt: sales.paidAt }).from(sales).where(isNotNull(sales.externalId))
      : [],
  };
}

/** Works out what a file would add. With `commit`, also saves it, all or nothing. */
export async function runImport(input: { fileName: string; bytes: Uint8Array; options: ImportOptions; commit: boolean; userId: string }): Promise<ImportResult> {
  const o = optionsSchema.parse(input.options);
  const sheets = await readImportFile(input.fileName, input.bytes);
  const sheet = sheets.find((s) => s.name === o.sheet) ?? sheets[0];
  const headerRow = findHeaderRow(o.kind, sheet.rows);
  const { data, footers } = dataRows(sheet.rows, headerRow);

  const width = data.reduce((max, r) => Math.max(max, r.cells.length), sheet.rows[headerRow]?.length ?? 0);
  const columns = Array.from({ length: width }, (_, index) => ({
    index,
    name: text(sheet.rows[headerRow]?.[index]) || `Column ${index + 1}`,
    sample: text(data.find((r) => text(r.cells[index]))?.cells[index]).slice(0, 60),
  }));
  const mapping: Mapping = o.mapping ?? suggestMapping(o.kind, sheet.rows[headerRow] ?? []);
  const missing = KIND_INFO[o.kind].fields.filter((f) => f.required && mapping[f.key] == null).map((f) => f.label);
  const column = (key: string) => (mapping[key] == null ? [] : data.map((r) => r.cells[mapping[key]!] ?? null));
  const detected = detectDateOrder(column("date"));
  const dateOrder = o.dateOrder ?? detected.order;

  return db.transaction(async (tx) => {
    // One import at a time, so a double click can't save the same rows twice.
    if (input.commit) await tx.execute(LOCK);
    const existing = await loadExisting(tx, o.kind);
    if (o.locationId && !existing.locations.some((l) => l.id === o.locationId)) throw new ImportFileError("That location no longer exists. Reload the page.");

    const fileLocations = new Map(column("location").map(text).filter(Boolean).map((name) => [nameKey(name), name]));
    const result: ImportResult = {
      sheets: sheets.map((s) => s.name),
      sheet: sheet.name,
      columns,
      mapping,
      missing,
      dateOrder,
      dateOrderUnclear: detected.unclear && !o.dateOrder,
      fileLocations: [...fileLocations].slice(0, 50).map(([key, name]) => ({ key, name, locationId: matchLocation(name, existing.locations, o.locationMap) })),
      counts: { rows: data.length, create: 0, update: 0, skip: 0, error: 0, warnings: 0, totalIdr: null },
      notices: footers ? [`${footers} total lines at the end of the file are left out.`] : [],
      rows: [],
      batchId: null,
    };
    if (missing.length) {
      if (input.commit) throw new ImportFileError(`Choose a column for: ${missing.join(", ")}.`);
      return result;
    }

    const plan = buildPlan(o.kind, data, existing, {
      mapping,
      dateOrder,
      locationId: o.locationId ?? null,
      locationMap: o.locationMap,
      defaultDurationMin: o.defaultDurationMin,
      updateExisting: o.updateExisting,
      now: new Date(),
    });
    for (const row of plan.rows) {
      result.counts[row.action]++;
      if (hasWarning(row)) result.counts.warnings++;
    }
    if (o.kind === "sales") {
      result.counts.totalIdr = (plan as Plan<RecordFor["sales"]>).rows.reduce((sum, r) => sum + (r.record?.status === "paid" ? r.record.totalIdr : 0), 0);
    }
    result.notices.push(...plan.notices);
    // Problems first, because those need a decision.
    const rank = (r: (typeof plan.rows)[number]) => (r.action === "error" ? 0 : hasWarning(r) ? 1 : r.action === "skip" ? 3 : 2);
    const visible = [...plan.rows].sort((a, b) => rank(a) - rank(b) || a.row - b.row).map(({ row, action, label, messages }) => ({ row, action, label, messages }));
    result.rows = visible.slice(0, SHOWN_ROWS);

    if (input.commit && (result.counts.create || result.counts.update || plan.links.length)) {
      const problems = visible.filter((r) => r.action === "error" || hasWarning(r)).slice(0, KEPT_PROBLEMS);
      const [batch] = await tx
        .insert(importBatches)
        .values({ source: "old_pos", fileName: input.fileName.slice(0, 200), kind: o.kind, status: "completed", rowCount: result.counts.create + result.counts.update, errors: problems, createdBy: input.userId })
        .returning({ id: importBatches.id });
      await save(tx, o.kind, plan, batch.id);
      result.batchId = batch.id;
    }
    return result;
  });
}

function chunks<T>(list: T[], size = 500): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
}

async function save(tx: Tx, kind: ImportKind, plan: Plan<RecordFor[ImportKind]>, batchId: string) {
  const records = <K extends ImportKind>() => plan.rows.flatMap((r) => (r.action === "create" && r.record ? [r.record as RecordFor[K]] : []));
  const updates = <K extends ImportKind>() =>
    plan.rows.flatMap((r) => (r.action === "update" && r.update ? [r.update as { id: string; changes: Partial<RecordFor[K]> }] : []));
  const from = { importBatchId: batchId };
  if (kind === "services") {
    for (const part of chunks(records<"services">())) await tx.insert(services).values(part.map((s) => ({ ...s, ...from })));
    for (const { id, changes } of updates<"services">()) await tx.update(services).set(changes).where(eq(services.id, id));
  }
  if (kind === "products") {
    for (const part of chunks(records<"products">())) await tx.insert(products).values(part.map((p) => ({ ...p, ...from })));
    for (const { id, changes } of updates<"products">()) await tx.update(products).set(changes).where(eq(products.id, id));
  }
  if (kind === "staff") {
    for (const part of chunks(records<"staff">())) await tx.insert(staff).values(part.map((s) => ({ ...s, commissionPct: s.commissionPct ?? 0, ...from })));
  }
  if (kind === "customers") {
    for (const part of chunks(records<"customers">())) await tx.insert(customers).values(part.map((c) => ({ ...c, ...from })));
    for (const link of plan.links) {
      await tx.update(customers).set({ externalId: link.externalId }).where(and(eq(customers.id, link.customerId), isNull(customers.externalId)));
    }
  }
  if (kind === "sales") {
    for (const part of chunks(records<"sales">())) {
      const withIds = part.map((sale) => ({ id: randomUUID() as string, sale }));
      await tx.insert(sales).values(
        withIds.map(({ id, sale }) => ({
          id,
          receiptNo: sale.receiptNo,
          externalId: sale.externalId,
          locationId: sale.locationId,
          customerId: sale.customerId,
          status: sale.status,
          subtotalIdr: sale.subtotalIdr,
          discountIdr: sale.discountIdr,
          taxIdr: sale.taxIdr,
          tipIdr: sale.tipIdr,
          totalIdr: sale.totalIdr,
          paidAt: sale.paidAt,
          importBatchId: batchId,
        })),
      );
      const items = withIds.flatMap(({ id, sale }) => sale.items.map((item) => ({ ...item, saleId: id })));
      for (const some of chunks(items)) await tx.insert(saleItems).values(some);
      const paid = withIds.flatMap(({ id, sale }) => {
        if (sale.status === "void" || sale.totalIdr === 0) return [];
        const payment = { saleId: id, method: sale.method, amountIdr: sale.totalIdr, reference: sale.reference, paidAt: sale.paidAt };
        // Refunds are negative payments, so a refunded sale adds up to zero.
        return sale.status === "refunded" ? [payment, { ...payment, amountIdr: -sale.totalIdr }] : [payment];
      });
      for (const some of chunks(paid)) await tx.insert(payments).values(some);
    }
  }
}

export async function listImports() {
  return db
    .select({
      id: importBatches.id, fileName: importBatches.fileName, kind: importBatches.kind, status: importBatches.status,
      rowCount: importBatches.rowCount, createdAt: importBatches.createdAt,
    })
    .from(importBatches)
    .orderBy(desc(importBatches.createdAt))
    .limit(30);
}

/**
 * Removes what an import added. Anything used since, such as a customer who has booked, is kept.
 * Prices changed by "update existing" are not put back.
 */
export async function undoImport(batchId: string): Promise<{ removed: number; kept: number }> {
  return db.transaction(async (tx) => {
    await tx.execute(LOCK);
    const [batch] = await tx.select().from(importBatches).where(eq(importBatches.id, batchId));
    if (!batch || batch.status !== "completed") throw new ImportFileError("This import was already undone.");
    const unused = (table: AnyPgTable, column: AnyPgColumn, id: AnyPgColumn) => notExists(tx.select({ one: sql`1` }).from(table).where(eq(column, id)));
    // Items and payments go with their sale.
    const sources = {
      sales: { table: sales, checks: [] },
      customers: { table: customers, checks: [unused(bookings, bookings.customerId, customers.id), unused(sales, sales.customerId, customers.id)] },
      staff: { table: staff, checks: [unused(bookings, bookings.staffId, staff.id), unused(saleItems, saleItems.staffId, staff.id)] },
      services: { table: services, checks: [unused(bookingServices, bookingServices.serviceId, services.id), unused(saleItems, saleItems.serviceId, services.id)] },
      products: { table: products, checks: [unused(saleItems, saleItems.productId, products.id)] },
    };
    const { table, checks } = sources[batch.kind as ImportKind];
    const mine = eq(table.importBatchId, batchId);
    const removed = (await tx.delete(table).where(and(mine, ...checks)).returning({ id: table.id })).length;
    const kept = await tx.$count(table, mine);
    await tx.update(importBatches).set({ status: "undone" }).where(eq(importBatches.id, batchId));
    return { removed, kept };
  });
}
