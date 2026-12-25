import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { Weekday } from "../lib/time";

/**
 * Row level security is on with no policies: hosts such as Supabase also expose tables over a public web API, and
 * this closes it. The app connects as the tables' owner, which is not affected.
 */

/** Money columns are whole rupiah (integer up to 2.1 billion per row). Never floats. */

/** Local business time, "HH:mm". A missing or null day means closed / not working. */
export type WeekHours = Partial<Record<Weekday, { open: string; close: string } | null>>;

export const userRole = pgEnum("user_role", ["owner", "manager", "cashier"]);
export const bookingStatus = pgEnum("booking_status", [
  "confirmed",
  "checked_in",
  "completed",
  "cancelled",
  "no_show",
]);
export const bookingSource = pgEnum("booking_source", ["web", "admin", "pos", "import"]);
export const saleStatus = pgEnum("sale_status", ["open", "paid", "void", "refunded"]);
export const paymentMethod = pgEnum("payment_method", ["cash", "card", "qris", "transfer", "other"]);

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const at = (name: string) => timestamp(name, { withTimezone: true });

export const locations = pgTable("locations", {
  id: id(),
  createdAt: createdAt(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  address: text("address"),
  phone: text("phone"),
  mapsUrl: text("maps_url"),
  openingHours: jsonb("opening_hours").$type<WeekHours>().notNull().default({}),
  active: boolean("active").notNull().default(true),
  /** Receipt numbering: take the next number with UPDATE ... SET n = n + 1 RETURNING inside the sale transaction. */
  receiptPrefix: text("receipt_prefix").notNull().default(""),
  nextReceiptSeq: integer("next_receipt_seq").notNull().default(1),
}).enableRLS();

export const users = pgTable("users", {
  id: id(),
  createdAt: createdAt(),
  /** Always stored lowercase. Email and password open the dashboard; staff who only use the POS have neither. */
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  /** Keyed hash of the 4-digit POS code (see src/lib/staff-code.ts). Unique, because the code alone says who it is. */
  codeHash: text("code_hash").unique(),
  name: text("name").notNull(),
  role: userRole("role").notNull(),
  /** Null means every location. */
  locationId: uuid("location_id").references(() => locations.id),
  active: boolean("active").notNull().default(true),
}).enableRLS();

/** Devices the owner or a manager has approved for the POS. Staff codes work only on these. */
export const tills = pgTable("tills", {
  id: id(),
  createdAt: createdAt(),
  name: text("name").notNull(),
  locationId: uuid("location_id").references(() => locations.id),
  approvedBy: uuid("approved_by").references(() => users.id),
}).enableRLS();

export const importBatches = pgTable("import_batches", {
  id: id(),
  createdAt: createdAt(),
  source: text("source").notNull(),
  fileName: text("file_name").notNull(),
  kind: text("kind").notNull(),
  status: text("status").notNull(),
  rowCount: integer("row_count").notNull().default(0),
  errors: jsonb("errors").$type<unknown[]>().notNull().default([]),
  createdBy: uuid("created_by").references(() => users.id),
}).enableRLS();

const imported = () => ({
  externalId: text("external_id"),
  importBatchId: uuid("import_batch_id").references(() => importBatches.id),
});

export const staff = pgTable("staff", {
  id: id(),
  createdAt: createdAt(),
  name: text("name").notNull(),
  locationId: uuid("location_id").notNull().references(() => locations.id),
  bio: text("bio"),
  photoUrl: text("photo_url"),
  commissionPct: real("commission_pct").notNull().default(0),
  /** Null means "same as the location's opening hours". */
  workingHours: jsonb("working_hours").$type<WeekHours>(),
  active: boolean("active").notNull().default(true),
  ...imported(),
}).enableRLS();

/** Holidays, sick days, lunch blocks. Availability excludes these. */
export const timeOff = pgTable(
  "time_off",
  {
    id: id(),
    createdAt: createdAt(),
    staffId: uuid("staff_id").notNull().references(() => staff.id, { onDelete: "cascade" }),
    startsAt: at("starts_at").notNull(),
    endsAt: at("ends_at").notNull(),
    reason: text("reason"),
  },
  (t) => [index("time_off_staff_idx").on(t.staffId, t.startsAt)],
).enableRLS();

export const services = pgTable("services", {
  id: id(),
  createdAt: createdAt(),
  name: text("name").notNull(),
  description: text("description"),
  category: text("category").notNull(),
  durationMin: integer("duration_min").notNull(),
  priceIdr: integer("price_idr").notNull(),
  active: boolean("active").notNull().default(true),
  ...imported(),
}).enableRLS();

export const products = pgTable("products", {
  id: id(),
  createdAt: createdAt(),
  name: text("name").notNull(),
  sku: text("sku").unique(),
  priceIdr: integer("price_idr").notNull(),
  active: boolean("active").notNull().default(true),
  ...imported(),
}).enableRLS();

export const customers = pgTable(
  "customers",
  {
    id: id(),
    createdAt: createdAt(),
    name: text("name").notNull(),
    phone: text("phone"),
    email: text("email"),
    notes: text("notes"),
    ...imported(),
  },
  (t) => [
    index("customers_phone_idx").on(t.phone),
    index("customers_email_idx").on(t.email),
    uniqueIndex("customers_external_idx").on(t.externalId),
  ],
).enableRLS();

/**
 * Overlapping active bookings for one staff member are rejected by the database:
 * see the bookings_no_overlap exclusion constraint in drizzle/0001_booking_overlap.sql.
 */
export const bookings = pgTable(
  "bookings",
  {
    id: id(),
    createdAt: createdAt(),
    locationId: uuid("location_id").notNull().references(() => locations.id),
    staffId: uuid("staff_id").notNull().references(() => staff.id),
    customerId: uuid("customer_id").notNull().references(() => customers.id),
    startsAt: at("starts_at").notNull(),
    endsAt: at("ends_at").notNull(),
    status: bookingStatus("status").notNull().default("confirmed"),
    source: bookingSource("source").notNull(),
    notes: text("notes"),
    ...imported(),
  },
  (t) => [
    index("bookings_location_start_idx").on(t.locationId, t.startsAt),
    index("bookings_staff_start_idx").on(t.staffId, t.startsAt),
    index("bookings_customer_idx").on(t.customerId),
    uniqueIndex("bookings_external_idx").on(t.locationId, t.externalId),
  ],
).enableRLS();

export const bookingServices = pgTable(
  "booking_services",
  {
    id: id(),
    createdAt: createdAt(),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id").notNull().references(() => services.id),
    priceIdr: integer("price_idr").notNull(),
    durationMin: integer("duration_min").notNull(),
  },
  (t) => [index("booking_services_booking_idx").on(t.bookingId)],
).enableRLS();

export const shifts = pgTable(
  "shifts",
  {
    id: id(),
    createdAt: createdAt(),
    locationId: uuid("location_id").notNull().references(() => locations.id),
    openedBy: uuid("opened_by").notNull().references(() => users.id),
    closedBy: uuid("closed_by").references(() => users.id),
    openedAt: at("opened_at").notNull().defaultNow(),
    closedAt: at("closed_at"),
    openingCashIdr: integer("opening_cash_idr").notNull().default(0),
    countedCashIdr: integer("counted_cash_idr"),
    expectedCashIdr: integer("expected_cash_idr"),
    note: text("note"),
  },
  // At most one open shift per location.
  (t) => [uniqueIndex("shifts_one_open_idx").on(t.locationId).where(sql`${t.closedAt} is null`)],
).enableRLS();

export const sales = pgTable(
  "sales",
  {
    id: id(),
    createdAt: createdAt(),
    receiptNo: text("receipt_no").notNull(),
    locationId: uuid("location_id").notNull().references(() => locations.id),
    shiftId: uuid("shift_id").references(() => shifts.id),
    bookingId: uuid("booking_id").references(() => bookings.id),
    customerId: uuid("customer_id").references(() => customers.id),
    cashierId: uuid("cashier_id").references(() => users.id),
    status: saleStatus("status").notNull().default("open"),
    subtotalIdr: integer("subtotal_idr").notNull().default(0),
    discountIdr: integer("discount_idr").notNull().default(0),
    taxIdr: integer("tax_idr").notNull().default(0),
    tipIdr: integer("tip_idr").notNull().default(0),
    totalIdr: integer("total_idr").notNull().default(0),
    paidAt: at("paid_at"),
    note: text("note"),
    ...imported(),
  },
  (t) => [
    uniqueIndex("sales_receipt_idx").on(t.locationId, t.receiptNo),
    uniqueIndex("sales_external_idx").on(t.locationId, t.externalId),
    index("sales_location_paid_idx").on(t.locationId, t.paidAt),
    index("sales_customer_idx").on(t.customerId),
  ],
).enableRLS();

export const saleItems = pgTable(
  "sale_items",
  {
    id: id(),
    createdAt: createdAt(),
    saleId: uuid("sale_id").notNull().references(() => sales.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id").references(() => services.id),
    productId: uuid("product_id").references(() => products.id),
    staffId: uuid("staff_id").references(() => staff.id),
    name: text("name").notNull(),
    qty: integer("qty").notNull().default(1),
    unitPriceIdr: integer("unit_price_idr").notNull(),
    discountIdr: integer("discount_idr").notNull().default(0),
    totalIdr: integer("total_idr").notNull(),
  },
  (t) => [index("sale_items_sale_idx").on(t.saleId), index("sale_items_staff_idx").on(t.staffId)],
).enableRLS();

export const payments = pgTable(
  "payments",
  {
    id: id(),
    createdAt: createdAt(),
    saleId: uuid("sale_id").notNull().references(() => sales.id, { onDelete: "cascade" }),
    /** The shift whose cash drawer this moved. A refund can fall in a later shift than its sale. */
    shiftId: uuid("shift_id").references(() => shifts.id),
    method: paymentMethod("method").notNull(),
    /** Refunds are negative rows. */
    amountIdr: integer("amount_idr").notNull(),
    reference: text("reference"),
    paidAt: at("paid_at").notNull().defaultNow(),
  },
  (t) => [index("payments_sale_idx").on(t.saleId), index("payments_paid_idx").on(t.paidAt)],
).enableRLS();

export const expenses = pgTable(
  "expenses",
  {
    id: id(),
    createdAt: createdAt(),
    locationId: uuid("location_id").notNull().references(() => locations.id),
    category: text("category").notNull(),
    amountIdr: integer("amount_idr").notNull(),
    /** Business-local calendar date, "YYYY-MM-DD". */
    spentOn: date("spent_on", { mode: "string" }).notNull(),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id),
  },
  (t) => [index("expenses_location_date_idx").on(t.locationId, t.spentOn)],
).enableRLS();

/** Studio-wide settings. Read and write through src/lib/settings.ts. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedAt: at("updated_at").notNull().defaultNow(),
}).enableRLS();

/** Counters behind src/lib/rate-limit.ts (login and public booking). */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: at("reset_at").notNull(),
}).enableRLS();

export type Location = typeof locations.$inferSelect;
export type User = typeof users.$inferSelect;
export type Staff = typeof staff.$inferSelect;
export type Service = typeof services.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type Shift = typeof shifts.$inferSelect;
export type Sale = typeof sales.$inferSelect;
export type SaleItem = typeof saleItems.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type ImportBatch = typeof importBatches.$inferSelect;
export type Role = (typeof userRole.enumValues)[number];
export type BookingStatus = (typeof bookingStatus.enumValues)[number];
export type PaymentMethod = (typeof paymentMethod.enumValues)[number];
