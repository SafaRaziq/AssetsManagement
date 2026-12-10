import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { DepartmentColumns, StatusDoughnut, ValueByYearLine } from "@/components/dashboard/charts";
import { StatTile } from "@/components/app/stat-tile";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ASSET_STATUSES, STATUS_LABELS } from "@/lib/assets";
import { formatDate, formatMoney, formatNumber, isExpired } from "@/lib/format";
import { requireOrg } from "@/lib/org";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, can } from "@/lib/permissions";
import { buildReport } from "@/lib/report-data";
import { parseFilters } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Dashboard" };

/**
 * Dashboard: four numbers and three charts (doughnut, columns, line) about the asset register.
 *
 * The page (a Server Component) loads the assets once and counts them in
 * JavaScript; the charts (components/dashboard/charts.tsx, Chart.js) only
 * draw the totals. RLS decides which assets are counted: managers, viewers and
 * auditors see the whole company, staff only their own assets.
 * Fine for a few thousand assets (Supabase returns at most 1,000 rows per query
 * by default; Phase 8 reports can count inside the database instead).
 */
export default async function DashboardPage() {
  const { organization, role } = await requireOrg();
  const seesAll = can(role, "viewAllAssets");
  const supabase = await createClient();

  // Expiry alerts (warranty, road tax…) for the next 30 days: the same data as
  // the "Warranty & expiry alerts" report (lib/report-data.ts).
  const expiry = seesAll
    ? await buildReport("expiry", parseFilters({ days: "30" }),
        { supabase, organizationId: organization.id, currency: organization.currency })
    : null;
  // Coming up first (soonest first), then what already expired (most recent first).
  const expiryList = expiry
    ? [...expiry.rows.filter((r) => (r[2] as number) >= 0), ...expiry.rows.filter((r) => (r[2] as number) < 0).reverse()]
    : [];
  const expiredCount = expiryList.filter((r) => (r[2] as number) < 0).length;

  const { data } = await supabase
    .from("assets")
    .select("status, purchase_cost, purchase_date, warranty_expiry, department:departments(name)")
    .eq("organization_id", organization.id);
  const assets = data ?? [];
  // Disposed assets are history: they don't count towards what the company owns now.
  const active = assets.filter((a) => a.status !== "disposed");

  const totalValue = active.reduce((sum, a) => sum + Number(a.purchase_cost ?? 0), 0);
  const inUse = active.filter((a) => a.status === "in_use").length;
  const warrantyExpired = active.filter((a) => a.warranty_expiry && isExpired(a.warranty_expiry)).length;

  // Chart 1 (doughnut): every status, in the fixed order, including disposed.
  const statusSlices = ASSET_STATUSES.map((st) => ({
    key: st, label: STATUS_LABELS[st], count: assets.filter((a) => a.status === st).length,
  }));

  // Chart 2 (columns): current assets per department, biggest first. More than 8
  // departments would need more than 8 colours, so the smallest are joined as "Other".
  const deptCounts = new Map<string, number>();
  for (const a of active) {
    const name = a.department?.name ?? "No department";
    deptCounts.set(name, (deptCounts.get(name) ?? 0) + 1);
  }
  let byDepartment = [...deptCounts.entries()].sort((x, y) => y[1] - x[1]);
  if (byDepartment.length > 8) {
    const other = byDepartment.slice(7).reduce((sum, [, n]) => sum + n, 0);
    byDepartment = [...byDepartment.slice(0, 7), ["Other", other]];
  }

  // Chart 3 (line): purchase value per year, every year from the first purchase to the
  // last (years without purchases show 0). Disposed assets count: they were bought.
  const valueByYear = new Map<number, number>();
  for (const a of assets) {
    if (!a.purchase_date) continue;
    const year = Number(a.purchase_date.slice(0, 4));
    valueByYear.set(year, (valueByYear.get(year) ?? 0) + Number(a.purchase_cost ?? 0));
  }
  const yearList = [...valueByYear.keys()].sort();
  const years: number[] = [];
  for (let y = yearList[0]; y <= yearList.at(-1)!; y++) years.push(y);

  const money = (n: number) => formatMoney(n, organization.currency);

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{organization.name}</h1>
        <p className="text-muted-foreground" title={ROLE_DESCRIPTIONS[role]}>
          Dashboard · signed in as {ROLE_LABELS[role]}
        </p>
      </div>

      {seesAll ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label="Total assets" value={formatNumber(active.length)} note="Not counting disposed" />
            <StatTile label="Total purchase value" value={money(totalValue)} note="Not counting disposed" />
            <StatTile label="In use" value={formatNumber(inUse)} note="Assigned to an employee" />
            <StatTile label="Warranty expired" value={formatNumber(warrantyExpired)} note="Still in the company" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Assets by status</CardTitle>
                <CardDescription>Share of all assets, including disposed</CardDescription>
              </CardHeader>
              <CardContent><StatusDoughnut slices={statusSlices} /></CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Assets by department</CardTitle>
                <CardDescription>Number of assets, not counting disposed</CardDescription>
              </CardHeader>
              <CardContent>
                {byDepartment.length ? (
                  <DepartmentColumns labels={byDepartment.map(([name]) => name)} values={byDepartment.map(([, n]) => n)} />
                ) : <p className="text-sm text-muted-foreground">No assets yet.</p>}
              </CardContent>
            </Card>
          </div>

          {expiry && (
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="grid gap-1.5">
                  <CardTitle className="flex items-center gap-2">
                    <CalendarClock className="size-4 text-amber-600 dark:text-amber-400" /> Expired or expiring within 30 days
                  </CardTitle>
                  <CardDescription>
                    Warranties and other expiry dates such as road tax: {expiryList.length - expiredCount} coming up,{" "}
                    {expiredCount} already expired
                  </CardDescription>
                </div>
                <Link href="/reports/expiry" className="shrink-0 text-sm text-primary hover:underline">Full report</Link>
              </CardHeader>
              <CardContent>
                {expiryList.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nothing expires in the next 30 days.</p>
                ) : (
                  <ul className="grid gap-2 text-sm">
                    {/* Row columns: alert, date, days left, what, tag, asset, … (see expiryReport). */}
                    {expiryList.slice(0, 6).map(([, date, left, what, tag, name]) => (
                      <li key={`${tag}-${what}`} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-mono text-xs text-muted-foreground">{tag}</span>
                        <span>{name}</span>
                        <span className="text-muted-foreground">{what}</span>
                        <span className={(left as number) < 0 ? "font-medium text-destructive" : "text-amber-700 dark:text-amber-400"}>
                          {(left as number) < 0 ? `expired ${formatDate(date as string)}` : `${formatDate(date as string)} (${left} days)`}
                        </span>
                      </li>
                    ))}
                    {expiryList.length > 6 && (
                      <li className="text-muted-foreground">and {expiryList.length - 6} more…</li>
                    )}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Purchase value by year</CardTitle>
              <CardDescription>Total purchase cost of the assets bought each year, in {organization.currency}</CardDescription>
            </CardHeader>
            <CardContent>
              {years.length ? (
                <ValueByYearLine years={years.map(String)} values={years.map((y) => valueByYear.get(y) ?? 0)}
                  currency={organization.currency} />
              ) : <p className="text-sm text-muted-foreground">No purchase dates yet.</p>}
            </CardContent>
          </Card>
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Assets assigned to you" value={formatNumber(active.length)}
            note={<Link href="/assets" className="underline">See my assets</Link>} />
        </div>
      )}
    </div>
  );
}
