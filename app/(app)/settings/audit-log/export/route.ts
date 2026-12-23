import { notFound } from "next/navigation";
import {
  ACTION_LABELS, actorText, auditQuery, changeList, parseAuditFilters, resolveNames, TABLE_LABELS, type AuditRow,
} from "@/lib/audit-log";
import { formatDateTime } from "@/lib/format";
import { todayIso } from "@/lib/maintenance";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { fetchAll } from "@/lib/report-data";
import { toCsv, toXlsx } from "@/lib/report-export";
import type { CellValue, ReportTable } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

/** At most this many audit lines in one file (keeps the download fast). */
const MAX_LINES = 20000;

/**
 * Download the audit log. URL: /settings/audit-log/export?format=csv|xlsx&<the page's filters>
 * One row per changed FIELD, so an auditor can sort and filter it in Excel.
 * Same rule as the page: only Administrators and Auditors.
 */
export async function GET(request: Request) {
  const { organization, role } = await requireOrg();
  if (!can(role, "viewAuditLog")) notFound();

  const url = new URL(request.url);
  const filters = parseAuditFilters(Object.fromEntries(url.searchParams));
  const supabase = await createClient();
  const rows = (await fetchAll<AuditRow>((from, to) =>
    auditQuery(supabase, organization.id, filters)
      .order("occurred_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, Math.min(to, MAX_LINES - 1)),
  )).slice(0, MAX_LINES);

  // Names behind the ids, 50 lines at a time (keeps each lookup short).
  const names = new Map<string, string>();
  for (let i = 0; i < rows.length; i += 50) {
    for (const [id, name] of await resolveNames(supabase, rows.slice(i, i + 50))) names.set(id, name);
  }

  const table: ReportTable = {
    columns: [
      { label: "When", type: "text", width: 20 },
      { label: "Who", type: "text", width: 28 },
      { label: "Action", type: "text", width: 10 },
      { label: "What", type: "text", width: 18 },
      { label: "Record", type: "text", width: 36 },
      { label: "Field", type: "text", width: 20 },
      { label: "Old value", type: "text", width: 28 },
      { label: "New value", type: "text", width: 28 },
    ],
    rows: rows.flatMap((row) => {
      const base: CellValue[] = [
        formatDateTime(row.occurred_at), actorText(row), ACTION_LABELS[row.action] ?? row.action,
        TABLE_LABELS[row.table_name] ?? row.table_name, row.record_label,
      ];
      const changes = changeList(row, names);
      if (!changes.length) return [[...base, null, null, null]];
      return changes.map((c) => [...base, c.label, c.before ?? null, c.after ?? null]);
    }),
    summary: [],
  };

  const name = `audit-log-${todayIso()}`;
  if (url.searchParams.get("format") === "xlsx") {
    return new Response(await toXlsx(table, "Audit log"), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${name}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }
  return new Response(toCsv(table), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
