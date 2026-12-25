/**
 * Made-up data only. Run with:
 *   npx tsx --conditions=react-server --test src/features/import/import.test.ts
 */
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { KIND_INFO, IMPORT_KINDS } from "./fields";
import { runImport, undoImport, type ImportOptions } from "./run";
import { suggestMapping } from "./table";
import { detectDateOrder, parseDate, parseDuration, parseMethod, parseMoney, parsePhone, parseStatus, type Cell } from "./values";

const money = (c: Cell) => {
  const r = parseMoney(c);
  return r.ok ? r.value : null;
};
const date = (c: Cell, order: "dmy" | "mdy" = "dmy", time: Cell = null) => {
  const r = parseDate(c, order, time);
  return r.ok ? r.value.toISOString().slice(0, 16) : null;
};
const phone = (c: Cell) => {
  const r = parsePhone(c);
  return r.ok ? r.value.display : null;
};

test("money", () => {
  const cases: [Cell, number | null][] = [
    ["150.000", 150000], ["150,000", 150000], ["Rp 150.000,00", 150000], ["IDR 1,250,000.00", 1250000], ["1.250.000", 1250000],
    ["150000.00", 150000], ["150000.0000", 150000], ["1500000.000", 1500000], ["150k", 150000], ["1,5jt", 1500000], ["150rb", 150000],
    ["Rp150.000,-", 150000], ["(50.000)", -50000], ["-50.000", -50000], ["0", 0], ["-", 0], [150000, 150000], [150000.4, 150000],
    ["abc", null], ["1.50.000", null], ["12.34.56", null], ["10%", null], ["", null], ["1,250.000,00", null],
  ];
  for (const [input, want] of cases) assert.equal(money(input), want, String(input));
});

test("dates are read as Bali time", () => {
  const cases: [Cell, string | null][] = [
    ["2026-03-04", "2026-03-04T04:00"], ["2026-03-04 13:05:09", "2026-03-04T05:05"], ["2026-03-04T13:05:00Z", "2026-03-04T13:05"],
    ["2026-03-04T13:05:00+08:00", "2026-03-04T05:05"], ["2026-03-04T13:05:00.000Z", "2026-03-04T13:05"], ["04/03/2026", "2026-03-04T04:00"], ["4/3/26 1:05 PM", "2026-03-04T05:05"],
    ["04-03-2026 00:30", "2026-03-03T16:30"], ["04.03.2026 13.05", "2026-03-04T05:05"], ["4 Mar 2026, 13:05", "2026-03-04T05:05"],
    ["4 Agustus 2026", "2026-08-04T04:00"], ["Mar 4, 2026 1:05 pm", "2026-03-04T05:05"], ["Wednesday, 4 March 2026", "2026-03-04T04:00"],
    [new Date("2026-03-04T13:05:00Z"), "2026-03-04T05:05"], [46085, "2026-03-04T04:00"],
    ["31/02/2026", null], ["2026-13-01", null], ["4 Foo 2026", null], ["yesterday", null], ["04/03/2026 25:00", null], ["", null],
  ];
  for (const [input, want] of cases) assert.equal(date(input), want, String(input));
  assert.equal(date("03/04/2026", "mdy"), "2026-03-04T04:00");
  assert.equal(date("04/03/2026", "dmy", "14:30"), "2026-03-04T06:30");
  assert.deepEqual(detectDateOrder(["01/02/2026", "13/02/2026"]), { order: "dmy", unclear: false });
  assert.deepEqual(detectDateOrder(["01/02/2026", "02/13/2026"]), { order: "mdy", unclear: false });
  assert.deepEqual(detectDateOrder(["01/02/2026"]), { order: "dmy", unclear: true });
  assert.deepEqual(detectDateOrder(["2026-01-02"]), { order: "dmy", unclear: false });
});

test("phones, durations, methods and statuses", () => {
  for (const p of ["0812-0000-0001", "+62 812 0000 0001", "62812 0000 0001", 81200000001, "+62 (0)812 0000 0001"]) assert.equal(phone(p), "+6281200000001");
  assert.equal(phone("+61 412 000 000"), "+61412000000");
  assert.equal(phone("0412 000 000"), "0412000000");
  assert.equal(phone("6.28E+11"), null);
  for (const [input, want] of [["45", 45], ["45 min", 45], ["1h 30m", 90], ["1:30", 90], ["1 jam 30 menit", 90], ["1.5 hours", 90], ["2 hours", 120]] as const) {
    assert.deepEqual(parseDuration(input), { ok: true, value: want }, input);
  }
  assert.equal(parseDuration("soon").ok, false);
  for (const [input, want] of [["Tunai", "cash"], ["Debit BCA", "card"], ["GoPay", "qris"], ["Bank Transfer", "transfer"], ["Cash + Card", "other"], ["Voucher", "other"]] as const) {
    assert.equal(parseMethod(input), want, input);
  }
  assert.deepEqual(["Lunas", "", "Batal", "Refunded", "Pending", "Zzz"].map(parseStatus), ["paid", "paid", "void", "refunded", "open", null]);
});

test("our own example files map every column", () => {
  for (const kind of IMPORT_KINDS) {
    const { fields } = KIND_INFO[kind];
    assert.deepEqual(suggestMapping(kind, fields.map((f) => f.label)), Object.fromEntries(fields.map((f, i) => [f.key, i])), kind);
  }
});

test("columns of a typical export are recognised", () => {
  const m = suggestMapping("sales", ["Transaction No", "Tanggal", "Outlet", "Customer Name", "Item Name", "Qty", "Harga", "Diskon", "Total (Rp)", "Metode Pembayaran", "Kapster"]);
  assert.deepEqual(
    Object.fromEntries(Object.entries(m).filter(([, v]) => v != null)),
    { receipt: 0, date: 1, location: 2, customer: 3, item: 4, qty: 5, unitPrice: 6, discount: 7, total: 8, method: 9, staff: 10 },
  );
  assert.equal(suggestMapping("customers", ["First Name", "Last Name", "Mobile"]).name, 0);
});

// Database tests use an in-memory database with the app's real migrations.
let ubud1 = "";
let ubud2 = "";
let userId = "";

before(async () => {
  const memory = drizzle(new PGlite({ extensions: { btree_gist } }), { schema });
  await migrate(memory, { migrationsFolder: "drizzle" });
  (globalThis as unknown as { __studioDb: unknown }).__studioDb = memory;
  const places = await db.insert(schema.locations).values([{ slug: "studio-1", name: "Ubud Studio 1" }, { slug: "studio-2", name: "Ubud Studio 2" }]).returning();
  [ubud1, ubud2] = places.map((p) => p.id);
  [{ id: userId }] = await db.insert(schema.users).values({ email: "a@example.com", passwordHash: "x", name: "Test", role: "owner" }).returning();
});

const run = (csv: string | Uint8Array, options: ImportOptions, commit = true) =>
  runImport({ fileName: "test.csv", bytes: typeof csv === "string" ? new TextEncoder().encode(csv) : csv, options, commit, userId });
const tally = (r: Awaited<ReturnType<typeof run>>) => [r.counts.create, r.counts.update, r.counts.skip, r.counts.error];

test("services: preview saves nothing, re-run adds nothing, prices update only when asked", async () => {
  const csv = "Service;Price;Duration\nHaircut;150.000;45\nBeard trim;80.000;\nhaircut ;150.000;45\nBroken;abc;10\n";
  assert.deepEqual(tally(await run(csv, { kind: "services" }, false)), [2, 0, 1, 1]);
  assert.equal(await db.$count(schema.services), 0);
  assert.deepEqual(tally(await run(csv, { kind: "services" })), [2, 0, 1, 1]);
  assert.deepEqual(tally(await run(csv, { kind: "services" })), [0, 0, 3, 1]);
  const dearer = "Service,Price\nHaircut,175000\n";
  const kept = await run(dearer, { kind: "services" });
  assert.match(kept.rows[0].messages[0], /which is kept/);
  assert.deepEqual(tally(await run(dearer, { kind: "services", updateExisting: true })), [0, 1, 0, 0]);
  const [cut] = await db.select().from(schema.services).where(eq(schema.services.name, "Haircut"));
  assert.deepEqual([cut.priceIdr, cut.durationMin, cut.category], [175000, 45, "Other"]);
});

test("products and staff", async () => {
  assert.deepEqual(tally(await run("Product,SKU,Price\nPomade,P1,120000\nPomade XL,p1,150000\nWax,,90000\n", { kind: "products" })), [2, 0, 1, 0]);
  const csv = "Name,Branch,Commission\nMade,Main,40%\nKetut,Second,\nMade,Second,35\n";
  const unmatched = await run(csv, { kind: "staff" }, false);
  assert.deepEqual(tally(unmatched), [0, 0, 0, 3]);
  const locationMap = { main: ubud1, second: ubud2 };
  assert.deepEqual(tally(await run(csv, { kind: "staff", locationMap })), [3, 0, 0, 0]);
  assert.deepEqual(tally(await run(csv, { kind: "staff", locationMap })), [0, 0, 3, 0]);
});

test("customers: matched by contact and name, linked to old IDs, never merged across people", async () => {
  await db.insert(schema.customers).values({ name: "Web Booker", phone: "081200000009" });
  const csv = [
    "Customer ID,Name,Phone,Email",
    "C1,Ana Sample,0812-0000-0001,ana@example.com",
    "C2,Budi Sample,+62 812 0000 0001,",
    "C3,Web Booker,+62 812 0000 0009,",
    "C1,Someone Else,0813 0000 0002,",
    "C4,No Contact,,",
    ",,,",
  ].join("\n");
  const first = await run(csv, { kind: "customers" });
  assert.deepEqual(tally(first), [3, 0, 1, 1]);
  const [linked] = await db.select().from(schema.customers).where(eq(schema.customers.name, "Web Booker"));
  assert.equal(linked.externalId, "C3");
  assert.deepEqual(tally(await run(csv, { kind: "customers" })), [0, 0, 4, 1]);
});

const SALES = [
  "Sales report,,,,,,,,,,",
  "Receipt No,Date,Item,Qty,Unit Price,Discount,Total,Payment Method,Status,Staff,Customer ID",
  "R1,13/01/2026 10:00,Haircut,1,150000,20000,210000,Cash,Paid,Made,C1",
  "R1,13/01/2026 10:00,Beard trim,1,80000,20000,210000,Cash,Paid,Made,C1",
  "R2,13/01/2026 11:00,Pomade,2,120000,,240000,QRIS,Paid,Unknown,",
  "R3,13/01/2026 12:00,Haircut,1,150000,,150000,Card,Void,Made,",
  "R4,13/01/2026 13:00,Haircut,1,150000,,150000,Card,Refunded,Made,",
  "R5,13/01/2026 14:00,Haircut,1,150000,,100000,Cash,Paid,Made,",
  "R6,99/01/2026,Haircut,1,150000,,150000,Cash,Paid,Made,",
  "R1,14/01/2026 10:00,Haircut,1,150000,,150000,Cash,Paid,Made,",
  "Total,,,,,,700000,,,,",
].join("\n");

test("sales: grouping, totals, payments, links, re-runs and undo", async () => {
  const options: ImportOptions = { kind: "sales", locationId: ubud1 };
  const first = await run(SALES, options);
  assert.deepEqual(tally(first), [6, 0, 0, 1]);
  assert.equal(first.counts.totalIdr, 210000 + 240000 + 100000 + 150000);

  const all = await db.select().from(schema.sales);
  for (const s of all) assert.equal(s.totalIdr, s.subtotalIdr - s.discountIdr + s.taxIdr + s.tipIdr);
  const r1 = all.find((s) => s.externalId === "R1")!;
  assert.deepEqual([r1.subtotalIdr, r1.discountIdr, r1.totalIdr, r1.receiptNo], [230000, 20000, 210000, "OLD-R1"]);
  assert.equal(r1.paidAt!.toISOString(), "2026-01-13T02:00:00.000Z");
  const [ana] = await db.select().from(schema.customers).where(eq(schema.customers.externalId, "C1"));
  assert.equal(r1.customerId, ana.id);
  assert.ok(all.some((s) => s.externalId === "R1@2026-01-14"));

  const items = await db.select().from(schema.saleItems);
  assert.equal(items.length, 7);
  assert.ok(items.filter((i) => i.name === "Haircut").every((i) => i.serviceId && i.staffId));
  assert.ok(items.find((i) => i.name === "Pomade")!.productId);
  const paid = await db.select().from(schema.payments);
  assert.equal(paid.reduce((sum, p) => sum + p.amountIdr, 0), first.counts.totalIdr);

  assert.deepEqual(tally(await run(SALES, options)), [0, 0, 6, 1]);
  // The same numbers at the other studio are other sales.
  assert.deepEqual(tally(await run(SALES, { ...options, locationId: ubud2 }, false)), [6, 0, 0, 1]);

  assert.deepEqual(await undoImport(first.batchId!), { removed: 6, kept: 0 });
  assert.deepEqual([await db.$count(schema.sales), await db.$count(schema.saleItems), await db.$count(schema.payments)], [0, 0, 0]);
  await assert.rejects(undoImport(first.batchId!), /already undone/);
  assert.deepEqual(tally(await run(SALES, options)), [6, 0, 0, 1]);
});

test("sales: other report layouts", async () => {
  const o: ImportOptions = { kind: "sales", locationId: ubud2 };
  const perLine = await run("Invoice,Date,Item,Total\nA1,2026-02-01,Haircut,150000\nA1,2026-02-01,Beard trim,80000\n", o, false);
  assert.deepEqual([perLine.counts.create, perLine.counts.totalIdr], [1, 230000]);
  const blanks = await run("Invoice,Date,Item,Item total,Total\nA1,2026-02-01,Haircut,150000,230000\n,,Beard trim,80000,\n", o, false);
  assert.deepEqual([blanks.counts.create, blanks.counts.totalIdr, blanks.counts.warnings], [1, 230000, 0]);
  const taxed = await run("Invoice,Date,Item,Price,Tax,Tip,Total\nA1,2026-02-01,Haircut,110000,10000,,110000\nA2,2026-02-01,Haircut,110000,,5000,110000\n", o, false);
  assert.deepEqual([taxed.counts.create, taxed.counts.totalIdr, taxed.counts.warnings], [2, 225000, 2]);
  const summary = await run("Date,Total\n2026-02-01,150000\n2026-02-01,150000\n", o);
  assert.deepEqual(tally(summary), [2, 0, 0, 0]);
  assert.deepEqual(tally(await run("Date,Total\n2026-02-01,150000\n2026-02-01,150000\n", o)), [0, 0, 2, 0]);
  const bad = await run("Invoice,Date,Total\nB1,2026-02-01,-150000\nB2,2099-02-01,150000\nB3,,150000\nB4,2026-02-01,\n", o, false);
  assert.deepEqual(tally(bad), [0, 0, 0, 4]);
});

test("majoo: .xls files and its Indonesian headings", async () => {
  const { utils, write } = await import("@e965/xlsx");
  const xls = (rows: unknown[][]) => {
    const book = utils.book_new();
    utils.book_append_sheet(book, utils.aoa_to_sheet(rows, { UTC: true, cellDates: true }), "Laporan");
    return new Uint8Array(write(book, { type: "array", bookType: "biff8" }));
  };
  const o: ImportOptions = { kind: "sales", locationId: ubud2 };
  const sales = await run(
    xls([
      ["Laporan Detail Penjualan"],
      [],
      ["Nomor Transaksi", "Tanggal Transaksi", "Outlet", "Nama Pelanggan", "Nama Produk", "Harga Jual", "Total Pajak", "Total Penjualan", "Metode Pembayaran", "Status Pembayaran"],
      ["M-1", new Date("2026-03-04T13:05:00Z"), "Ubud Studio 1", "Ana Sample", "Haircut", 150000, 0, 150000, "Tunai", "Lunas"],
    ]),
    o,
  );
  assert.deepEqual([tally(sales), sales.counts.totalIdr, sales.rows[0].row], [[1, 0, 0, 0], 150000, 4]);
  const [sale] = await db.select().from(schema.sales).where(eq(schema.sales.externalId, "M-1"));
  assert.deepEqual([sale.paidAt!.toISOString(), sale.locationId], ["2026-03-04T05:05:00.000Z", ubud1]);

  const html = "<table><tr><th>Nama Produk</th><th>Kode SKU</th><th>Harga Beli</th><th>Harga Jual</th></tr><tr><td>Clay</td><td>007</td><td>90.000</td><td>150.000</td></tr></table>";
  await run(html, { kind: "products" });
  const [clay] = await db.select().from(schema.products).where(eq(schema.products.name, "Clay"));
  assert.deepEqual([clay.priceIdr, clay.sku], [150000, "007"]);
  const m = suggestMapping("customers", ["Kode Pelanggan", "Nama Pelanggan", "Nomor Telepon", "Email", "Jenis Kelamin", "Catatan"]);
  assert.deepEqual(m, { externalId: 0, name: 1, lastName: null, phone: 2, email: 3, notes: 5 });
});

test("two imports at once don't save twice", async () => {
  const csv = "Name,Phone\nTwice Sample,081300000077\n";
  const both = await Promise.all([run(csv, { kind: "customers" }), run(csv, { kind: "customers" })]);
  assert.deepEqual(both.map((r) => r.counts.create).sort(), [0, 1]);
});

test("undo keeps customers who have sales", async () => {
  const added = await run("ID,Name\nZ1,Has Sale\nZ2,No Sale\n", { kind: "customers" });
  await run("Invoice,Date,Total,Customer ID\nZ-1,2026-02-03,50000,Z1\n", { kind: "sales", locationId: ubud1 });
  assert.deepEqual(await undoImport(added.batchId!), { removed: 1, kept: 1 });
});

test("files that can't be read say why", async () => {
  await assert.rejects(run("", { kind: "customers" }), /empty/);
  await assert.rejects(run("%PDF-1.7", { kind: "customers" }), /not a CSV or Excel/);
  await assert.rejects(run(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, ...Array(1000).fill(0)]), { kind: "customers" }), /could not be read/);
  await assert.rejects(run(new Uint8Array([0x50, 0x4b, 3, 4, 9, 9]), { kind: "customers" }), /could not be read/);
  assert.deepEqual((await run("foo,bar\n1,2\n", { kind: "customers" }, false)).missing, ["Customer name"]);
});
