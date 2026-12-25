import "server-only";
import Papa from "papaparse";
import readExcel from "read-excel-file/node";
import type { Cell } from "./values";

export class ImportFileError extends Error {}

export const MAX_ROWS = 50_000;
export type Sheet = { name: string; rows: Cell[][] };

function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export async function readImportFile(fileName: string, bytes: Uint8Array): Promise<Sheet[]> {
  let sheets: Sheet[];
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const isOldExcel = bytes[0] === 0xd0 && bytes[1] === 0xcf;
  if (isOldExcel) {
    throw new ImportFileError("This is an older or password-protected Excel file. Open it in Excel or Google Sheets, save it as .xlsx or .csv, and upload that.");
  }
  if (isZip) {
    try {
      sheets = (await readExcel(Buffer.from(bytes))).map((s) => ({ name: s.sheet, rows: s.data as Cell[][] }));
    } catch {
      throw new ImportFileError("This Excel file could not be read. Save it again as .xlsx or .csv and upload that.");
    }
  } else {
    const content = decode(bytes);
    if (/^\s*(<|%PDF)/.test(content) || content.includes("\u0000")) {
      throw new ImportFileError(`${fileName} is not a CSV or Excel file. Export it from the old POS as CSV or .xlsx.`);
    }
    const parsed = Papa.parse<string[]>(content.replace(/^sep=.\r?\n/i, ""), {
      delimitersToGuess: [",", ";", "\t", "|"],
      skipEmptyLines: false,
    });
    if (parsed.errors.some((e) => e.type === "Quotes")) {
      throw new ImportFileError("This CSV has a quotation mark that is never closed, so its rows can't be told apart. Export it again or save it as .xlsx.");
    }
    sheets = [{ name: "CSV", rows: parsed.data }];
  }
  sheets = sheets.filter((s) => s.rows.some((row) => row.some((cell) => cell != null && cell !== "")));
  if (!sheets.length) throw new ImportFileError("This file is empty.");
  if (sheets.some((s) => s.rows.length > MAX_ROWS)) {
    throw new ImportFileError(`This file has more than ${MAX_ROWS.toLocaleString("en")} rows. Export it in smaller periods, such as one year at a time.`);
  }
  return sheets;
}
