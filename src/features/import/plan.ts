/**
 * Decides what each row would do, without touching the database.
 * The preview and the real import both use this, so what is previewed is what gets saved.
 */
import { createHash } from "node:crypto";
import { formatIDR } from "@/lib/money";
import { toBusinessDate } from "@/lib/time";
import type { DateOrder, ImportKind, Mapping, PreviewRow } from "./fields";
import type { DataRow } from "./table";
import {
  nameKey, parseActive, parseDate, parseDuration, parseEmail, parseMethod, parseMoney, parsePercent, parsePhone, parseQty,
  parseStatus, text, type Cell, type Parsed, type PaymentMethod,
} from "./values";

export type Existing = {
  locations: { id: string; name: string; slug: string }[];
  services: { id: string; name: string; priceIdr: number }[];
  products: { id: string; name: string; sku: string | null; priceIdr: number }[];
  staff: { id: string; name: string; locationId: string | null }[];
  customers: { id: string; name: string; phone: string | null; email: string | null; externalId: string | null }[];
  sales: { locationId: string; externalId: string | null; paidAt: Date | null }[];
};

export type PlanOptions = {
  mapping: Mapping;
  dateOrder: DateOrder;
  /** Used for rows that don't name a location. */
  locationId: string | null;
  /** Location names in the file, keyed with nameKey, to a location id. */
  locationMap: Record<string, string>;
  defaultDurationMin: number;
  /** Services and products only: overwrite the details of ones already in the app instead of leaving them alone. */
  updateExisting: boolean;
  now: Date;
};

export type ServiceRecord = { name: string; priceIdr: number; durationMin: number; category: string; description: string | null; active: boolean };
export type ProductRecord = { name: string; priceIdr: number; sku: string | null; active: boolean };
export type StaffRecord = { name: string; locationId: string; commissionPct: number | null; bio: string | null; active: boolean };
export type CustomerRecord = { name: string; phone: string | null; email: string | null; notes: string | null; externalId: string | null };
export type SaleItemRecord = {
  serviceId: string | null; productId: string | null; staffId: string | null;
  name: string; qty: number; unitPriceIdr: number; discountIdr: number; totalIdr: number;
};
export type SaleRecord = {
  receiptNo: string; externalId: string; locationId: string; customerId: string | null; status: "paid" | "void" | "refunded";
  subtotalIdr: number; discountIdr: number; taxIdr: number; tipIdr: number; totalIdr: number; paidAt: Date;
  method: PaymentMethod; reference: string | null; items: SaleItemRecord[];
};
export type RecordFor = {
  services: ServiceRecord; products: ProductRecord; staff: StaffRecord; customers: CustomerRecord; sales: SaleRecord;
};

export type PlannedRow<T> = PreviewRow & {
  record?: T;
  /** For "update": what to change, and only what the file says. */
  update?: { id: string; changes: Partial<T> };
};
export type Plan<T> = {
  rows: PlannedRow<T>[];
  /** Customers already in the app who gain their old POS ID, so past sales can find them. */
  links: { customerId: string; externalId: string }[];
  notices: string[];
};

/** Reads mapped cells of one row and collects what is wrong with them. */
class Reader {
  errors: string[] = [];
  warnings: string[] = [];
  constructor(private cells: Cell[], private mapping: Mapping) {}
  cell(key: string): Cell {
    const index = this.mapping[key];
    return index == null ? null : (this.cells[index] ?? null);
  }
  text(key: string): string {
    return text(this.cell(key));
  }
  /** Null when blank. A bad value is an error, or a warning if the row is still useful without it. */
  value<T>(key: string, parse: (cell: Cell) => Parsed<T>, level: "error" | "warning" = "error"): T | null {
    const cell = this.cell(key);
    if (!text(cell)) return null;
    const result = parse(cell);
    if (result.ok) return result.value;
    if (level === "error") this.errors.push(result.error);
    else this.warnings.push(`${result.error}, so it is left out`);
    return null;
  }
}


export function matchLocation(name: string, locations: Existing["locations"], map: Record<string, string>): string | null {
  const key = nameKey(name);
  if (map[key] && locations.some((l) => l.id === map[key])) return map[key];
  const exact = locations.filter((l) => nameKey(l.name) === key || nameKey(l.slug) === key);
  return exact.length === 1 ? exact[0].id : null;
}

function locationFor(r: Reader, existing: Existing, o: PlanOptions): string | null {
  const name = r.text("location");
  const id = name ? matchLocation(name, existing.locations, o.locationMap) : o.locationId;
  if (!id) r.errors.push(name ? `choose which studio location "${name}" is` : "choose a location");
  return id;
}

function simplePlan<T>(data: DataRow[], o: PlanOptions, visit: (r: Reader) => { label: string; record: T | null; skip?: string; update?: PlannedRow<T>["update"] }): PlannedRow<T>[] {
  return data.map(({ row, cells }) => {
    const r = new Reader(cells, o.mapping);
    const { label, record, skip, update } = visit(r);
    if (r.errors.length) return { row, action: "error", label, messages: r.errors };
    if (skip) return { row, action: "skip", label, messages: [skip] };
    if (update) return { row, action: "update", label, messages: r.warnings, update };
    return { row, action: "create", label, messages: r.warnings, record: record! };
  });
}

function planServices(data: DataRow[], existing: Existing, o: PlanOptions): Plan<ServiceRecord> {
  const known = new Map<string, Known>(existing.services.map((s) => [nameKey(s.name), s]));
  const rows = simplePlan<ServiceRecord>(data, o, (r) => {
    const name = r.text("name");
    const price = r.value("price", parseMoney);
    const duration = r.value("duration", parseDuration, "warning");
    if (!name) r.errors.push("no name");
    checkPrice(r, price);
    if (r.errors.length) return { label: name, record: null };
    const label = `${name} · ${formatIDR(price!)}`;
    const details = { priceIdr: price!, ...optional(r, "category"), ...optional(r, "description"), ...(r.text("active") && { active: parseActive(r.cell("active")) }) };
    const match = known.get(nameKey(name));
    known.set(nameKey(name), { id: null, priceIdr: price! });
    if (match) return { label, record: null, ...alreadyThere(match, price!, o, { ...details, ...(duration != null && { durationMin: duration }) }) };
    if (duration == null) r.warnings.push(`no duration, so ${o.defaultDurationMin} minutes is used`);
    return {
      label,
      record: {
        name, priceIdr: price!, durationMin: duration ?? o.defaultDurationMin,
        category: r.text("category") || "Other", description: r.text("description") || null, active: parseActive(r.cell("active")),
      },
    };
  });
  return { rows, links: [], notices: [] };
}

type Known = { id: string | null; priceIdr: number };

const optional = <K extends string>(r: Reader, key: K) => (r.text(key) ? ({ [key]: r.text(key) } as Record<K, string>) : {});

/** What to do with a service or product that exists. `id` is null when it came from an earlier line of the same file. */
function alreadyThere<C>(match: Known, price: number, o: PlanOptions, changes: C): { skip: string } | { update: { id: string; changes: C } } {
  if (match.id == null) return { skip: "listed earlier in this file" };
  if (o.updateExisting) return { update: { id: match.id, changes } };
  return { skip: match.priceIdr === price ? "already in the app" : `already in the app at ${formatIDR(match.priceIdr)}, which is kept` };
}

function checkPrice(r: Reader, price: number | null) {
  if (price == null) {
    if (!r.errors.length) r.errors.push("no price");
  } else if (price < 0) r.errors.push("the price is below zero");
  else if (price > 0 && price < 1000) r.warnings.push(`${formatIDR(price)} looks low. Check if the old POS writes prices in thousands`);
}

function planProducts(data: DataRow[], existing: Existing, o: PlanOptions): Plan<ProductRecord> {
  const names = new Map<string, Known>(existing.products.map((p) => [nameKey(p.name), p]));
  const skus = new Map<string, Known>(existing.products.flatMap((p) => (p.sku ? [[p.sku.toLowerCase(), p]] : [])));
  const rows = simplePlan<ProductRecord>(data, o, (r) => {
    const name = r.text("name");
    const sku = r.text("sku") || null;
    const price = r.value("price", parseMoney);
    if (!name) r.errors.push("no name");
    checkPrice(r, price);
    if (r.errors.length) return { label: name, record: null };
    const label = `${name} · ${formatIDR(price!)}`;
    const match = (sku && skus.get(sku.toLowerCase())) || names.get(nameKey(name));
    const inFile = { id: null, priceIdr: price! };
    names.set(nameKey(name), inFile);
    if (sku) skus.set(sku.toLowerCase(), inFile);
    if (match) return { label, record: null, ...alreadyThere(match, price!, o, { priceIdr: price!, ...(r.text("active") && { active: parseActive(r.cell("active")) }) }) };
    return { label, record: { name, sku, priceIdr: price!, active: parseActive(r.cell("active")) } };
  });
  return { rows, links: [], notices: [] };
}

function planStaff(data: DataRow[], existing: Existing, o: PlanOptions): Plan<StaffRecord> {
  const seen = new Set(existing.staff.map((s) => `${s.locationId}|${nameKey(s.name)}`));
  const rows = simplePlan<StaffRecord>(data, o, (r) => {
    const name = r.text("name");
    const locationId = locationFor(r, existing, o);
    const commissionPct = r.value("commission", parsePercent, "warning");
    if (!name) r.errors.push("no name");
    if (r.errors.length) return { label: name, record: null };
    const key = `${locationId}|${nameKey(name)}`;
    if (seen.has(key)) return { label: name, record: null, skip: "already in the app at this location" };
    seen.add(key);
    return { label: name, record: { name, locationId: locationId!, commissionPct, bio: r.text("bio") || null, active: parseActive(r.cell("active")) } };
  });
  return { rows, links: [], notices: [] };
}

type KnownCustomer = Existing["customers"][number] & { phoneKey: string | null; record?: CustomerRecord };

class CustomerIndex {
  private byExternal = new Map<string, KnownCustomer>();
  private byPhone = new Map<string, KnownCustomer[]>();
  private byEmail = new Map<string, KnownCustomer[]>();
  private byName = new Map<string, KnownCustomer[]>();
  constructor(customers: Existing["customers"]) {
    customers.forEach((c) => this.add(c));
  }
  add(customer: Existing["customers"][number], record?: CustomerRecord) {
    const phone = customer.phone ? parsePhone(customer.phone) : null;
    const known: KnownCustomer = { ...customer, phoneKey: phone?.ok ? phone.value.key : null, record };
    const push = (map: Map<string, KnownCustomer[]>, key: string | null | undefined) => {
      if (key) map.set(key, [...(map.get(key) ?? []), known]);
    };
    if (known.externalId) this.byExternal.set(known.externalId, known);
    push(this.byPhone, known.phoneKey);
    push(this.byEmail, known.email?.toLowerCase());
    push(this.byName, nameKey(known.name));
  }
  link(known: KnownCustomer, externalId: string) {
    known.externalId = externalId;
    this.byExternal.set(externalId, known);
  }
  /**
   * The same person: same old-POS ID, else same name with the same phone or email, else same name where neither side
   * has contact details. Two different old-POS IDs are always two people, because the old POS kept them apart.
   */
  find(c: { externalId: string | null; phoneKey: string | null; email: string | null; name: string }): KnownCustomer | null {
    if (c.externalId && this.byExternal.has(c.externalId)) return this.byExternal.get(c.externalId)!;
    const possible = (this.byName.get(nameKey(c.name)) ?? []).filter((k) => !c.externalId || !k.externalId);
    if (!c.phoneKey && !c.email) return possible.find((k) => !k.phoneKey && !k.email) ?? null;
    return possible.find((k) => this.sharesContact(k, c)) ?? null;
  }
  sharesContact(known: KnownCustomer, c: { phoneKey: string | null; email: string | null }): boolean {
    return Boolean((c.phoneKey && known.phoneKey === c.phoneKey) || (c.email && known.email?.toLowerCase() === c.email));
  }
  withContact(phoneKey: string | null, email: string | null): KnownCustomer[] {
    return [...((phoneKey && this.byPhone.get(phoneKey)) || []), ...((email && this.byEmail.get(email)) || [])];
  }
  /** Who a past sale belongs to. Null when nobody fits or several people do. */
  forSale(externalId: string | null, phoneKey: string | null, name: string): KnownCustomer | null {
    if (externalId && this.byExternal.has(externalId)) return this.byExternal.get(externalId)!;
    const byPhone = this.withContact(phoneKey, null);
    const named = byPhone.filter((k) => nameKey(k.name) === nameKey(name));
    if (named.length) return named[0];
    if (byPhone.length === 1) return byPhone[0];
    return name ? this.onlyByName(name) : null;
  }
  private onlyByName(name: string): KnownCustomer | null {
    const list = this.byName.get(nameKey(name));
    return list?.length === 1 ? list[0] : null;
  }
}

function planCustomers(data: DataRow[], existing: Existing, o: PlanOptions): Plan<CustomerRecord> {
  const index = new CustomerIndex(existing.customers);
  const links: Plan<CustomerRecord>["links"] = [];
  const rows = simplePlan<CustomerRecord>(data, o, (r) => {
    const name = [r.text("name"), r.text("lastName")].filter(Boolean).join(" ");
    const phone = r.value("phone", parsePhone, "warning");
    const email = r.value("email", parseEmail, "warning");
    const externalId = r.text("externalId") || null;
    if (!name && !phone && !email) r.errors.push("no name, phone or email");
    if (r.errors.length) return { label: name, record: null };
    const label = name || phone?.display || email!;
    const contact = { phoneKey: phone?.key ?? null, email };
    const known = index.find({ externalId, ...contact, name: label });
    if (known) {
      const sameName = nameKey(known.name) === nameKey(label);
      if (!sameName && !index.sharesContact(known, contact) && (contact.phoneKey || contact.email || known.phoneKey || known.email)) {
        r.errors.push(`customer ID ${externalId} already belongs to ${known.name}`);
        return { label, record: null };
      }
      if (externalId && !known.externalId) {
        index.link(known, externalId);
        if (known.record) known.record.externalId = externalId;
        else links.push({ customerId: known.id, externalId });
      }
      return { label, record: null, skip: sameName ? "already in the app or earlier in this file" : `already in the app as ${known.name}` };
    }
    const sharing = index.withContact(contact.phoneKey, email)[0];
    if (sharing) r.warnings.push(`has the same phone or email as ${sharing.name}, and is kept as a separate customer`);
    const record = { name: label, phone: phone?.display ?? null, email, notes: r.text("notes") || null, externalId };
    index.add({ id: "", ...record }, record);
    return { label, record };
  });
  return { rows, links, notices: [] };
}

type SaleLine = { row: number; r: Reader };

function planSales(data: DataRow[], existing: Existing, o: PlanOptions): Plan<SaleRecord> {
  const has = (key: string) => o.mapping[key] != null;
  const notices: string[] = [];

  // Put the lines of each receipt together.
  const dayOf = (r: Reader) => {
    const parsed = parseDate(r.cell("date"), o.dateOrder, r.cell("time"));
    return parsed.ok ? toBusinessDate(parsed.value) : r.text("date");
  };
  const groups = new Map<string, SaleLine[]>();
  let previous: SaleLine[] | null = null;
  for (const { row, cells } of data) {
    const r = new Reader(cells, o.mapping);
    const receipt = r.text("receipt");
    // Some reports write the receipt number and date only on a receipt's first line.
    if (has("receipt") && !receipt && !r.text("date") && previous) {
      previous.push({ row, r });
      continue;
    }
    // The day is part of the key because some POS systems restart their numbering every day.
    const key = receipt ? JSON.stringify([receipt, nameKey(r.text("location")), dayOf(r)]) : `row ${row}`;
    const group = groups.get(key) ?? [];
    group.push({ row, r });
    groups.set(key, group);
    previous = group;
  }

  // "Total" can mean the line or the receipt. If it changes within one receipt, it means the line.
  const distinctTotals = (lines: SaleLine[]) => new Set(lines.map((l) => l.r.text("total")).filter(Boolean)).size;
  const totalIsPerLine = has("total") && !has("lineTotal") && [...groups.values()].some((g) => distinctTotals(g) > 1);
  if (totalIsPerLine) notices.push("The total differs between lines of the same receipt, so it is read as the total of each item.");

  const customers = new CustomerIndex(existing.customers);
  const services = new Map(existing.services.map((s) => [nameKey(s.name), s.id]));
  const products = new Map(existing.products.map((p) => [nameKey(p.name), p.id]));
  /** Day of each sale already known, by location and old receipt number. */
  const seen = new Map(existing.sales.map((s) => [`${s.locationId}|${s.externalId}`, s.paidAt ? toBusinessDate(s.paidAt) : ""]));
  let reusedNumbers = 0;
  const usedInFile = new Map<string, number>();
  const unknownStaff = new Set<string>();
  const unknownItems = new Set<string>();
  let unlinkedCustomers = 0;

  const rows = [...groups.values()].map((lines): PlannedRow<SaleRecord> => {
    const { row, r } = lines[0];
    const receipt = r.text("receipt");
    const errors: string[] = [];
    const warnings: string[] = [];
    const label = receipt || `Row ${row}`;
    const fail = (): PlannedRow<SaleRecord> => ({ row, action: "error", label, messages: [...new Set(errors)] });
    const first = (key: string) => lines.map((l) => l.r.text(key)).find(Boolean) ?? "";
    /** A receipt-level amount, which may be repeated on every line. */
    const receiptAmount = (key: string, name: string): number | null => {
      const values = new Set(lines.map((l) => l.r.value(key, parseMoney)).filter((v) => v != null));
      if (values.size > 1) errors.push(`the ${name} differs between lines of this receipt`);
      return values.size ? [...values][0] : null;
    };

    const locationId = locationFor(r, existing, o);
    const dateCell = r.cell("date");
    let paidAt: Date | null = null;
    if (!text(dateCell)) errors.push("no date");
    else {
      const parsed = parseDate(dateCell, o.dateOrder, r.cell("time"));
      if (!parsed.ok) errors.push(parsed.error);
      else if (parsed.value.getTime() > o.now.getTime() + 86_400_000) errors.push(`the date ${text(dateCell)} is in the future`);
      else paidAt = parsed.value;
    }
    const statusText = first("status");
    const status = parseStatus(statusText);
    if (!status) errors.push(`status "${statusText}" is not known`);
    if (status === "open") errors.push("not paid yet, so it is not a past sale. Ring it up in the new POS");

    const discount = Math.abs(receiptAmount("discount", "discount") ?? 0);
    let tax = receiptAmount("tax", "tax") ?? 0;
    const tip = receiptAmount("tip", "tip") ?? 0;
    const given = totalIsPerLine ? null : receiptAmount("total", "receipt total");
    if (tax < 0 || tip < 0 || (given ?? 0) < 0) {
      errors.push("this is a negative receipt, probably a refund. Mark the original sale as refunded instead");
    }

    const items: SaleItemRecord[] = [];
    for (const { r: line } of lines) {
      const itemName = line.text("item");
      const qty = line.value("qty", parseQty) ?? 1;
      const unit = line.value("unitPrice", parseMoney);
      const off = Math.abs(line.value("lineDiscount", parseMoney) ?? 0);
      const lineTotal = line.value(totalIsPerLine ? "total" : "lineTotal", parseMoney);
      errors.push(...line.errors);
      const item = priceLine(itemName || "Sale from old POS", qty, unit, off, lineTotal);
      if ((unit ?? 0) < 0 || item.totalIdr < 0) errors.push("an item is below zero, probably a refund. Mark the original sale as refunded instead");
      // Nothing to say about this line; the receipt total covers it.
      if (!itemName && unit == null && lineTotal == null) continue;

      const key = nameKey(itemName);
      const serviceId = services.get(key) ?? null;
      const productId = serviceId ? null : (products.get(key) ?? null);
      if (itemName && !serviceId && !productId) unknownItems.add(itemName);
      const staffName = line.text("staff") || first("staff");
      const staffId = staffName ? findStaff(staffName, locationId, existing.staff) : null;
      if (staffName && !staffId) unknownStaff.add(staffName);
      items.push({ ...item, serviceId, productId, staffId });
    }
    errors.push(...r.errors);
    if (errors.length) return fail();

    let subtotal = items.reduce((sum, item) => sum + item.totalIdr, 0);
    const priced = lines.some((l) => l.r.text("unitPrice") || l.r.text("lineTotal") || (totalIsPerLine && l.r.text("total")));
    if (!priced && given == null) {
      errors.push("no amount");
      return fail();
    }
    let total = given ?? subtotal - discount + tax + tip;
    let extraDiscount = 0;
    if (given != null) {
      // The old POS's total is what was paid, so it is kept and the parts are made to add up to it.
      let gap = given - (subtotal - discount + tax + tip);
      if (gap !== 0 && priced && tax > 0 && gap === -tax) {
        warnings.push(`prices already include ${formatIDR(tax)} tax, so it isn't added again`);
        tax = 0;
        gap = 0;
      } else if (gap !== 0 && priced && tip > 0 && gap === -tip) {
        warnings.push(`the ${formatIDR(tip)} tip is on top of the receipt total`);
        total = given + tip;
        gap = 0;
      }
      if (gap > 0) {
        const unpriced = items.filter((item) => item.totalIdr === 0);
        if (!priced && unpriced.length === 1) Object.assign(unpriced[0], priceLine(unpriced[0].name, unpriced[0].qty, null, 0, gap));
        else {
          const itemName = items.length ? "Difference in old POS" : "Sale from old POS";
          items.push({ ...priceLine(itemName, 1, gap, 0, null), serviceId: null, productId: null, staffId: null });
          if (items.length > 1) warnings.push(`the items add up to ${formatIDR(gap)} less than the total, so a line was added for the difference`);
        }
        subtotal += gap;
      } else if (gap < 0) {
        extraDiscount = -gap;
        warnings.push(`the total is ${formatIDR(-gap)} less than the items, so the difference is saved as a discount`);
      }
    }
    if (subtotal > 2_000_000_000 || total > 2_000_000_000) {
      errors.push("the amount is too large");
      return fail();
    }
    if (total < 0 || discount + extraDiscount > subtotal) {
      errors.push("the discount is larger than the items");
      return fail();
    }

    const methodText = first("method");
    const method = parseMethod(methodText);
    const phone = first("customerPhone");
    const parsedPhone = phone ? parsePhone(phone) : null;
    const customerName = first("customer");
    const customerExternal = first("customerId") || null;
    let customerId: string | null = null;
    if (customerExternal || parsedPhone?.ok || customerName) {
      const walkIn = /^(walk ?in( customer| guest)?|guest|general|umum|pelanggan umum|cash customer|no name)$/.test(nameKey(customerName));
      customerId = customers.forSale(customerExternal, parsedPhone?.ok ? parsedPhone.value.key : null, walkIn ? "" : customerName)?.id ?? null;
      if (!customerId && (!walkIn || customerExternal || parsedPhone?.ok)) unlinkedCustomers++;
    }

    // Without a receipt number, the sale's own content identifies it. Identical sales in one file are numbered.
    let externalId = receipt;
    if (!receipt) {
      const print = createHash("sha256")
        .update(JSON.stringify([paidAt!.toISOString(), total, methodText, customerName, phone, items.map((i) => [i.name, i.qty, i.totalIdr])]))
        .digest("hex")
        .slice(0, 12);
      const count = (usedInFile.get(`${locationId}|${print}`) ?? 0) + 1;
      usedInFile.set(`${locationId}|${print}`, count);
      externalId = `auto-${print}-${count}`;
    }
    const day = toBusinessDate(paidAt!);
    const usedOn = seen.get(`${locationId}|${externalId}`);
    if (usedOn != null && usedOn !== day) externalId = `${receipt}@${day}`;
    const key = `${locationId}|${externalId}`;
    if (seen.has(key)) return { row, action: "skip", label, messages: ["already imported"] };
    if (usedOn != null) reusedNumbers++;
    seen.set(key, day);

    return {
      row,
      action: "create",
      label: `${label} · ${formatIDR(total)}`,
      messages: warnings,
      record: {
        receiptNo: `OLD-${externalId}`, externalId, locationId: locationId!, customerId, status: status as SaleRecord["status"],
        subtotalIdr: subtotal, discountIdr: discount + extraDiscount, taxIdr: tax, tipIdr: tip, totalIdr: total, paidAt: paidAt!,
        method, reference: methodText || null, items,
      },
    };
  });

  const list = (names: Set<string>) => [...names].slice(0, 5).join(", ") + (names.size > 5 ? ` and ${names.size - 5} more` : "");
  if (unknownStaff.size) notices.push(`These staff aren't in the app, so their sales won't be credited to anyone: ${list(unknownStaff)}. Import staff first to fix this.`);
  if (unknownItems.size) notices.push(`These items aren't in the app's services or products. Their sales keep the name only: ${list(unknownItems)}.`);
  if (unlinkedCustomers) notices.push(`Sales whose customer isn't in the app or can't be told apart: ${unlinkedCustomers}. Import customers first to link them.`);
  if (reusedNumbers) notices.push(`Receipt numbers already used on another day: ${reusedNumbers}. They are treated as separate sales. If you imported these sales before with a different date format, undo that import first.`);
  if (!has("receipt")) notices.push("No receipt number column, so repeat sales are recognised by their date, amount and items.");
  return { rows, links: [], notices };
}

function findStaff(name: string, locationId: string | null, staff: Existing["staff"]): string | null {
  const same = staff.filter((s) => nameKey(s.name) === nameKey(name));
  const here = same.filter((s) => s.locationId === locationId);
  if (here.length === 1) return here[0].id;
  return same.length === 1 ? same[0].id : null;
}

/** Makes qty × unit price − discount equal the line total, trusting the line total most. */
function priceLine(name: string, qty: number, unit: number | null, off: number, lineTotal: number | null) {
  if (lineTotal == null) {
    const gross = (unit ?? 0) * qty;
    return { name, qty, unitPriceIdr: unit ?? 0, discountIdr: off, totalIdr: gross - off };
  }
  if (unit != null && unit * qty >= lineTotal) return { name, qty, unitPriceIdr: unit, discountIdr: unit * qty - lineTotal, totalIdr: lineTotal };
  if (lineTotal % qty === 0) return { name, qty, unitPriceIdr: lineTotal / qty, discountIdr: 0, totalIdr: lineTotal };
  return { name: `${name} (${qty}×)`, qty: 1, unitPriceIdr: lineTotal, discountIdr: 0, totalIdr: lineTotal };
}

export function buildPlan<K extends ImportKind>(kind: K, data: DataRow[], existing: Existing, options: PlanOptions): Plan<RecordFor[K]> {
  const plans = { services: planServices, products: planProducts, staff: planStaff, customers: planCustomers, sales: planSales };
  return plans[kind](data, existing, options) as unknown as Plan<RecordFor[K]>;
}
