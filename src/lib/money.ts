const plain = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

/** 150000 -> "Rp 150.000". Negative amounts -> "-Rp 150.000". */
export function formatIDR(amount: number): string {
  return `${amount < 0 ? "-" : ""}Rp ${plain.format(Math.abs(Math.round(amount)))}`;
}

/** Reads typed whole-rupiah input such as "150.000", "Rp 150,000" or "150000". Null when it is not a whole amount. */
export function parseIDR(input: string): number | null {
  const s = input.trim().replace(/^rp\.?\s*/i, "");
  if (!/^\d+$/.test(s) && !/^\d{1,3}([.,]\d{3})+$/.test(s)) return null;
  const n = Number(s.replace(/[.,]/g, ""));
  return Number.isSafeInteger(n) ? n : null;
}
