/** What can be imported, and which column headings we recognise. Safe to use in the browser. */

export const IMPORT_KINDS = ["services", "products", "staff", "customers", "sales"] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];

export type FieldDef = {
  key: string;
  label: string;
  required?: boolean;
  /** Known headings, English and Indonesian. Compared after removing case, spaces and punctuation. */
  aliases: string[];
  example: string;
};

const name = (label: string, aliases: string[], example: string): FieldDef => ({
  key: "name",
  label,
  required: true,
  aliases: ["name", "nama", ...aliases],
  example,
});

export const KIND_INFO: Record<ImportKind, { title: string; hint: string; majoo: string; fields: FieldDef[] }> = {
  services: {
    title: "Services",
    hint: "Haircuts, beard trims, color and other treatments with their prices.",
    majoo: "Open Penjualan, Produk, Produk Layanan. If there is no export there, try Daftar Produk.",
    fields: [
      name("Service name", ["service", "service name", "item", "item name", "treatment", "layanan", "nama layanan"], "Sample Haircut"),
      { key: "price", label: "Price (Rp)", required: true, aliases: ["price", "price idr", "harga", "harga jual", "selling price", "retail price", "rate", "amount"], example: "150000" },
      { key: "duration", label: "Duration (minutes)", aliases: ["duration", "duration min", "duration minutes", "minutes", "length", "durasi", "time"], example: "45" },
      { key: "category", label: "Category", aliases: ["category", "service category", "group", "type", "kategori"], example: "Hair" },
      { key: "description", label: "Description", aliases: ["description", "details", "notes", "deskripsi", "keterangan"], example: "Wash, cut and style" },
      { key: "active", label: "Active", aliases: ["active", "status", "enabled", "aktif", "is active"], example: "yes" },
    ],
  },
  products: {
    title: "Products",
    hint: "Pomade, shampoo and anything else sold at the counter.",
    majoo: "Open Penjualan, Produk, Daftar Produk, then \"Ekspor Data\".",
    fields: [
      name("Product name", ["product", "product name", "item", "item name", "produk", "nama produk", "nama barang"], "Sample Pomade"),
      { key: "price", label: "Price (Rp)", required: true, aliases: ["price", "price idr", "harga", "harga jual", "selling price", "retail price", "amount"], example: "120000" },
      { key: "sku", label: "SKU or barcode", aliases: ["sku", "barcode", "code", "product code", "item code", "kode", "kode barang", "kode sku", "nomor sku", "sku produk"], example: "POM-01" },
      { key: "active", label: "Active", aliases: ["active", "status", "enabled", "aktif", "is active"], example: "yes" },
    ],
  },
  staff: {
    title: "Staff",
    hint: "Barbers and stylists. Import them before past sales so sales are credited to the right person.",
    majoo: "We have not found a staff export in majoo. With a few people it is quicker to add them under Staff.",
    fields: [
      name("Staff name", ["staff", "staff name", "employee", "employee name", "barber", "stylist", "full name", "karyawan", "nama karyawan"], "Sample Barber"),
      { key: "location", label: "Location", aliases: ["location", "branch", "outlet", "store", "shop", "cabang", "lokasi"], example: "" },
      { key: "commission", label: "Commission (%)", aliases: ["commission", "commission pct", "commission rate", "komisi"], example: "40" },
      { key: "bio", label: "Bio", aliases: ["bio", "about", "description", "title", "position", "jabatan"], example: "Fades and classic cuts" },
      { key: "active", label: "Active", aliases: ["active", "status", "enabled", "aktif", "is active"], example: "yes" },
    ],
  },
  customers: {
    title: "Customers",
    hint: "Names, phone numbers and emails. Import them before past sales so visit history is linked.",
    majoo: "Open Penjualan, Pelanggan, Daftar Pelanggan, then \"Ekspor Data\" and \"Informasi Utama\".",
    fields: [
      name("Customer name", ["customer", "customer name", "client", "client name", "full name", "pelanggan", "nama pelanggan"], "Sample Customer"),
      { key: "lastName", label: "Last name", aliases: ["last name", "surname", "family name", "nama belakang"], example: "" },
      { key: "phone", label: "Phone", aliases: ["phone", "phone number", "mobile", "mobile number", "mobile phone", "whatsapp", "wa", "telephone", "tel", "contact", "telepon", "no telepon", "nomor telepon", "no telp", "no hp", "nomor hp", "hp", "handphone"], example: "0812 0000 0000" },
      { key: "email", label: "Email", aliases: ["email", "e mail", "email address", "alamat email"], example: "sample@example.com" },
      { key: "externalId", label: "Customer ID in the old POS", aliases: ["customer id", "client id", "customer code", "member id", "member no", "id", "id pelanggan", "kode pelanggan"], example: "C-001" },
      { key: "notes", label: "Notes", aliases: ["notes", "note", "comment", "comments", "remarks", "catatan", "keterangan"], example: "" },
    ],
  },
  sales: {
    title: "Past sales",
    hint: "One line per receipt, or one line per item with the receipt number repeated. Import this last.",
    majoo: "Export the report \"Laporan Detail Penjualan\". Download it the same day, because majoo removes it after a day.",
    fields: [
      { key: "receipt", label: "Receipt number", aliases: ["receipt", "receipt no", "receipt number", "receipt id", "invoice", "invoice no", "invoice number", "transaction id", "transaction no", "transaction number", "order id", "order no", "order number", "bill no", "sale id", "no struk", "no transaksi", "no nota", "nomor transaksi"], example: "R-1001" },
      { key: "date", label: "Date", required: true, aliases: ["date", "date time", "datetime", "sale date", "transaction date", "order date", "payment date", "paid at", "created at", "closed at", "tanggal", "tanggal transaksi", "tgl", "waktu transaksi", "waktu bayar", "waktu order"], example: "2026-01-31" },
      { key: "time", label: "Time (if in its own column)", aliases: ["time", "sale time", "transaction time", "order time", "jam", "waktu"], example: "14:30" },
      { key: "location", label: "Location", aliases: ["location", "branch", "outlet", "store", "shop", "cabang", "lokasi"], example: "" },
      { key: "item", label: "Service or product", aliases: ["item", "item name", "items", "service", "service name", "services", "product", "product name", "description", "layanan", "produk", "nama produk", "nama item"], example: "Sample Haircut" },
      { key: "qty", label: "Quantity", aliases: ["qty", "quantity", "count", "jumlah", "jumlah item", "jml"], example: "1" },
      { key: "unitPrice", label: "Unit price", aliases: ["unit price", "price", "item price", "harga", "harga satuan", "harga jual"], example: "150000" },
      { key: "lineDiscount", label: "Item discount", aliases: ["item discount", "line discount", "diskon item"], example: "" },
      { key: "lineTotal", label: "Item total", aliases: ["line total", "item total", "line amount", "item amount", "total item", "total harga"], example: "150000" },
      { key: "discount", label: "Receipt discount", aliases: ["discount", "total discount", "discount amount", "receipt discount", "diskon", "potongan"], example: "0" },
      { key: "tax", label: "Tax", aliases: ["tax", "vat", "tax amount", "total tax", "pajak", "total pajak", "ppn", "pb1"], example: "0" },
      { key: "tip", label: "Tip", aliases: ["tip", "tips", "gratuity"], example: "0" },
      { key: "total", label: "Receipt total", aliases: ["receipt total", "grand total", "total", "total amount", "amount", "net total", "net sales", "total paid", "amount paid", "total bayar", "total penjualan"], example: "150000" },
      { key: "method", label: "Payment method", aliases: ["payment method", "payment", "payment type", "paid by", "method", "tender", "metode pembayaran", "pembayaran", "jenis pembayaran"], example: "cash" },
      { key: "status", label: "Status", aliases: ["status", "payment status", "status pembayaran", "status transaksi", "sale status", "transaction status", "order status"], example: "paid" },
      { key: "staff", label: "Staff", aliases: ["staff", "staff name", "barber", "stylist", "employee", "served by", "sales person", "karyawan", "kapster"], example: "Sample Barber" },
      { key: "customer", label: "Customer name", aliases: ["customer", "customer name", "client", "client name", "pelanggan", "nama pelanggan"], example: "Sample Customer" },
      { key: "customerPhone", label: "Customer phone", aliases: ["customer phone", "client phone", "phone", "phone number", "mobile", "telepon", "no hp"], example: "0812 0000 0000" },
      { key: "customerId", label: "Customer ID in the old POS", aliases: ["customer id", "client id", "customer code", "member id", "id pelanggan"], example: "C-001" },
    ],
  },
};

/** Column number in the file for each field, or null when the file doesn't have it. */
export type Mapping = Record<string, number | null>;
export type DateOrder = "dmy" | "mdy";

export type PreviewRow = { row: number; action: "create" | "update" | "skip" | "error"; label: string; messages: string[] };

export type ImportResult = {
  sheets: string[];
  sheet: string;
  columns: { index: number; name: string; sample: string }[];
  mapping: Mapping;
  /** Required fields that have no column yet. When set, nothing below was worked out. */
  missing: string[];
  dateOrder: DateOrder;
  dateOrderUnclear: boolean;
  /** Location names found in the file, with the studio location each one is matched to. */
  fileLocations: { key: string; name: string; locationId: string | null }[];
  counts: { rows: number; create: number; update: number; skip: number; error: number; warnings: number; totalIdr: number | null };
  notices: string[];
  rows: PreviewRow[];
  /** Set once the import has been saved. */
  batchId: string | null;
};
