/** Finds the heading row and guesses which column is which. */
import { KIND_INFO, type ImportKind, type Mapping } from "./fields";
import { nameKey, text, type Cell } from "./values";

const squash = (value: string) => nameKey(value.replace(/([a-z])([A-Z])/g, "$1 $2")).replace(/\s/g, "");

export function suggestMapping(kind: ImportKind, header: Cell[]): Mapping {
  const names = header.map((cell) => squash(text(cell)));
  const taken = new Set<number>();
  const mapping: Mapping = {};
  const { fields } = KIND_INFO[kind];
  // The field whose alias list has the heading earliest gets the column.
  const matches = fields.flatMap((field, order) =>
    names.flatMap((name, index) => {
      const rank = name ? field.aliases.findIndex((alias) => squash(alias) === name) : -1;
      return rank < 0 ? [] : [{ key: field.key, index, rank, order }];
    }),
  );
  matches.sort((a, b) => a.rank - b.rank || a.order - b.order || a.index - b.index);
  for (const { key, index } of matches) {
    if (mapping[key] != null || taken.has(index)) continue;
    mapping[key] = index;
    taken.add(index);
  }
  // Then headings that only contain a known one, such as "Total (Rp)" or "First name".
  for (const field of fields) {
    if (mapping[field.key] != null) continue;
    const index = names.findIndex(
      (name, i) => name && !taken.has(i) && field.aliases.some((alias) => squash(alias).length >= 4 && name.includes(squash(alias))),
    );
    mapping[field.key] = index < 0 ? null : index;
    if (index >= 0) taken.add(index);
  }
  return mapping;
}

/** Reports often start with a title and a date range, so the heading row isn't always the first one. */
export function findHeaderRow(kind: ImportKind, rows: Cell[][]): number {
  const known = new Set(KIND_INFO[kind].fields.flatMap((f) => f.aliases.map(squash)));
  let best = -1;
  let bestScore = 0;
  rows.slice(0, 25).forEach((row, i) => {
    const score = new Set(row.map((cell) => squash(text(cell))).filter((name) => known.has(name))).size;
    if (score > bestScore) [best, bestScore] = [i, score];
  });
  if (best >= 0) return best;
  return Math.max(0, rows.findIndex((row) => row.filter((cell) => text(cell)).length > 1));
}

export type DataRow = { row: number; cells: Cell[] };

/** Rows under the heading, without blank lines and "Total" footers. `row` is the line number seen in the file. */
export function dataRows(rows: Cell[][], headerRow: number): { data: DataRow[]; footers: number } {
  let footers = 0;
  const data: DataRow[] = [];
  const headerKey = JSON.stringify(rows[headerRow]?.map(text));
  rows.forEach((cells, i) => {
    if (i <= headerRow || cells.every((cell) => !text(cell))) return;
    if (JSON.stringify(cells.map(text)) === headerKey) return;
    const first = text(cells.find((cell) => text(cell)));
    if (/^(grand |sub ?)?total\b\s*:?$|^jumlah\s*:?$|^total (sales|penjualan|transaksi)/i.test(first)) footers++;
    else data.push({ row: i + 1, cells });
  });
  return { data, footers };
}
