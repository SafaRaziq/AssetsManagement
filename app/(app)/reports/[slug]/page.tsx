import { notFound } from "next/navigation";
import { FileSpreadsheet, FileText } from "lucide-react";
import { BackLink } from "@/components/app/back-link";
import { StatTile } from "@/components/app/stat-tile";
import { PrintButton } from "@/components/reports/print-button";
import { ReportFilterBar } from "@/components/reports/report-filters";
import { ReportTableView, SCREEN_ROWS } from "@/components/reports/report-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { buildReport, loadFilterOptions } from "@/lib/report-data";
import { filtersToQuery, parseFilters, reportBySlug, thisYear } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Report" };

/**
 * One report. URL: /reports/<slug>?<filters>
 *   1. read the filters from the URL (parseFilters)
 *   2. build the table on the server (lib/report-data.ts)
 *   3. show headline numbers, the table, and Export / Print buttons.
 * The Export buttons call /reports/<slug>/export with the same filters.
 */
export default async function ReportPage({ params, searchParams }: PageProps<"/reports/[slug]">) {
  const { organization, role } = await requireOrg();
  const report = reportBySlug((await params).slug);
  if (!report || !can(role, "viewAllAssets")) notFound();

  const filters = parseFilters(await searchParams);
  const ctx = { supabase: await createClient(), organizationId: organization.id, currency: organization.currency };
  const [table, options] = await Promise.all([buildReport(report.slug, filters, ctx), loadFilterOptions(ctx)]);
  if (!table) notFound();

  const query = filtersToQuery(filters, report.filters);
  const exportHref = (format: "csv" | "xlsx") => `/reports/${report.slug}/export?format=${format}${query ? `&${query}` : ""}`;
  // The last six years for the year filter.
  const years = Array.from({ length: 6 }, (_, i) => String(Number(thisYear()) - i));

  return (
    // min-w-0: a wide table scrolls inside its card instead of stretching the whole page.
    <div className="grid min-w-0 gap-6 print:gap-3">
      {/* Reports are wide: print them on A4 landscape. */}
      <style>{"@page { size: A4 landscape; margin: 10mm; }"}</style>
      <BackLink href="/reports">Reports</BackLink>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{report.title}</h1>
          <p className="text-muted-foreground">{report.description}</p>
          {/* Only on paper: which company and when it was printed. */}
          <p className="hidden text-sm print:block">{organization.name} · printed {formatDateTime(new Date().toISOString())}</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {/* Plain links: the browser downloads the file. */}
          <Button asChild><a href={exportHref("xlsx")}><FileSpreadsheet /> Excel</a></Button>
          <Button variant="outline" asChild><a href={exportHref("csv")}><FileText /> CSV</a></Button>
          <PrintButton />
        </div>
      </div>

      <ReportFilterBar names={report.filters} values={filters} years={years} {...options} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {table.summary.map((s) => <StatTile key={s.label} label={s.label} value={s.value} />)}
      </div>

      <Card className="min-w-0 print:border-0 print:p-0 print:shadow-none">
        <CardHeader>
          <CardTitle>{table.rows.length} {table.rows.length === 1 ? "row" : "rows"}</CardTitle>
          {table.rows.length > SCREEN_ROWS && (
            <CardDescription>Showing the first {SCREEN_ROWS}. The Excel and CSV files have all of them.</CardDescription>
          )}
          {report.slug === "register" && (
            <CardDescription>
              Book value = purchase cost minus straight-line depreciation over the category&apos;s useful life
              (set under Master data → Categories). No useful life = no depreciation.
            </CardDescription>
          )}
        </CardHeader>
        <CardContent className="overflow-x-auto print:overflow-visible print:px-0">
          <ReportTableView table={table} currency={organization.currency} />
        </CardContent>
      </Card>
    </div>
  );
}
