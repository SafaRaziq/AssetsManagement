import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import type { CellValue, ColumnType, ReportTable } from "@/lib/reports";
import { cn } from "@/lib/utils";
import { Tr } from "@/components/i18n/tr";

/** On screen we show at most this many rows; the export always has all of them. */
export const SCREEN_ROWS = 500;

/** Shows one value the way its column type says. */
function show(value: CellValue, type: ColumnType, currency: string) {
  if (value === null || value === "") return "—";
  if (type === "money" && typeof value === "number") return formatMoney(value, currency);
  if (type === "number" && typeof value === "number") return formatNumber(value);
  if (type === "date" && typeof value === "string") return formatDate(value);
  return String(value);
}

/**
 * A report table: the same columns as the CSV / Excel file.
 * On paper the text is smaller and cells may wrap, so every column fits on A4 landscape.
 */
export function ReportTableView({ table, currency }: { table: ReportTable; currency: string }) {
  if (table.rows.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground"><Tr>Nothing matches these filters.</Tr></p>;
  }
  const right = (type: ColumnType) => type === "money" || type === "number";
  return (
    <Table className="text-xs print:text-[7pt] print:[&_td]:p-1 print:[&_td]:whitespace-normal print:[&_th]:h-auto print:[&_th]:p-1 print:[&_th]:whitespace-normal">
      <TableHeader>
        <TableRow>
          {table.columns.map((c) => (
            <TableHead key={c.label} className={cn("whitespace-nowrap", right(c.type) && "text-right")}><Tr>{c.label}</Tr></TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {table.rows.slice(0, SCREEN_ROWS).map((row, r) => (
          <TableRow key={r}>
            {row.map((v, i) => (
              <TableCell key={i} className={cn(right(table.columns[i].type) && "text-right tabular-nums",
                table.columns[i].type !== "text" && "whitespace-nowrap")}>
                {show(v, table.columns[i].type, currency)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
      {table.totals && (
        <TableFooter>
          <TableRow>
            {table.totals.map((v, i) => (
              <TableCell key={i} className={cn("font-semibold whitespace-nowrap", right(table.columns[i].type) && "text-right tabular-nums")}>
                {v === null ? "" : show(v, table.columns[i].type, currency)}
              </TableCell>
            ))}
          </TableRow>
        </TableFooter>
      )}
    </Table>
  );
}
