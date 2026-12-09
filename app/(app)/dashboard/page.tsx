import Link from "next/link";
import { DepartmentColumns, StatusDoughnut, ValueByYearLine } from "@/components/dashboard/charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ASSET_STATUSES, STATUS_LABELS } from "@/lib/assets";
import { formatMoney, formatNumber, isExpired } from "@/lib/format";
import { requireOrg } from "@/lib/org";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, can } from "@/lib/permissions";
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

/** One headline number with a label above and a short note below. */
function StatTile({ label, value, note }: { label: string; value: string; note: React.ReactNode }) {
  return (
    <Card className="gap-2">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl font-semibold">{value}</CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">{note}</CardContent>
    </Card>
  );
}
