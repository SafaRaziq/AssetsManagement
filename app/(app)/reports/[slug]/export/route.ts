import { notFound } from "next/navigation";
import { todayIso } from "@/lib/maintenance";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { buildReport } from "@/lib/report-data";
import { toCsv, toXlsx } from "@/lib/report-export";
import { parseFilters, reportBySlug } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

/**
 * Download a report. URL: /reports/<slug>/export?format=csv|xlsx&<the same filters as the page>
 *
 * A Route Handler (route.ts) answers with a FILE instead of a page. It builds
 * exactly the same table as the report page, then converts it
 * (lib/report-export.ts). Same rule as the page: Staff get 404.
 */
export async function GET(request: Request, ctx: RouteContext<"/reports/[slug]/export">) {
  const { organization, role } = await requireOrg();
  const report = reportBySlug((await ctx.params).slug);
  if (!report || !can(role, "viewAllAssets")) notFound();

  const url = new URL(request.url);
  const filters = parseFilters(Object.fromEntries(url.searchParams));
  const table = await buildReport(report.slug, filters, {
    supabase: await createClient(), organizationId: organization.id, currency: organization.currency,
  });
  if (!table) notFound();

  const name = `${report.slug}-${todayIso()}`;
  if (url.searchParams.get("format") === "xlsx") {
    return new Response(await toXlsx(table, report.title), {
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
