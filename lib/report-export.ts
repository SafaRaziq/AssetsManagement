import "server-only";
import writeExcelFile, { type Row } from "write-excel-file/universal";
import type { CellValue, ReportTable } from "@/lib/reports";

/**
 * Turns a report table (lib/report-data.ts) into a file to download.
 *   CSV   = plain text, opens in Excel, Google Sheets, anything.
 *   Excel = a real .xlsx: numbers stay numbers, dates stay dates, bold header,
 *           frozen top row, total line.
 */

/**
 * "Formula injection": a cell that starts with = + - @ is run as a FORMULA by
 * Excel. An asset named "=HYPERLINK(…)" could then do harm on the computer of
 * whoever opens the export. A leading ' makes Excel show it as plain text.
 */
function safeText(text: string) {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

/** One CSV field: quotes around it when needed, inner quotes doubled. */
function csvField(value: CellValue) {
  if (value === null) return "";
  const text = typeof value === "number" ? String(value) : safeText(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(table: ReportTable): string {
  const lines = [table.columns.map((c) => c.label), ...table.rows, ...(table.totals ? [table.totals] : [])]
    .map((row) => row.map(csvField).join(","));
  // ﻿ (a "BOM") tells Excel the file is UTF-8, so names like "Muniandy" or "Café" show correctly.
  return "﻿" + lines.join("\r\n") + "\r\n";
}

export async function toXlsx(table: ReportTable, sheetName: string): Promise<ArrayBuffer> {
  const cell = (value: CellValue, type: string, bold = false) => {
    if (value === null || value === "") return null;
    const style = bold ? { fontWeight: "bold" as const } : {};
    if (type === "money" && typeof value === "number") return { value, type: Number, format: "#,##0.00", ...style };
    if (type === "number" && typeof value === "number") return { value, type: Number, format: "#,##0", ...style };
    if (type === "date" && typeof value === "string") {
      // "2026-12-10" -> a real Excel date (midnight UTC, so it never shifts a day).
      return { value: new Date(`${value}T00:00:00Z`), type: Date, format: "d mmm yyyy", ...style };
    }
    return { value: safeText(String(value)), type: String, ...style };
  };

  const data: Row[] = [
    table.columns.map((c) => ({ value: c.label, fontWeight: "bold" as const, backgroundColor: "#E5E7EB" })),
    ...table.rows.map((row) => row.map((v, i) => cell(v, table.columns[i].type))),
    ...(table.totals ? [table.totals.map((v, i) => cell(v, table.columns[i].type, true))] : []),
  ];
  return writeExcelFile(data, {
    sheet: sheetName.slice(0, 31), // Excel allows at most 31 characters
    columns: table.columns.map((c) => ({ width: c.width ?? 14 })),
    stickyRowsCount: 1,
  }).toArrayBuffer();
}
