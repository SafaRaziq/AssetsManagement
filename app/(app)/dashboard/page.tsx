import Link from "next/link";
import { BarChart } from "@/components/dashboard/bar-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ASSET_STATUSES, SECTIONS, STATUS_LABELS, formatMoney, isExpired } from "@/lib/assets";
import { requireOrg } from "@/lib/org";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Dashboard" };

/**
 * Dashboard: four numbers and three charts about the asset register.
 *
 * The page (a Server Component) loads the assets once and counts them in
 * JavaScript; the charts (<BarChart>, a Client Component using Chart.js) only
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
    .select("status, purchase_cost, warranty_expiry, category:asset_categories(section), department:departments(name)")
    .eq("organization_id", organization.id);
  const assets = data ?? [];
  // Disposed assets are history: they don't count towards what the company owns now.
  const active = assets.filter((a) => a.status !== "disposed");

  const totalValue = active.reduce((sum, a) => sum + Number(a.purchase_cost ?? 0), 0);
  const inUse = active.filter((a) => a.status === "in_use").length;
  const warrantyExpired = active.filter((a) => a.warranty_expiry && isExpired(a.warranty_expiry)).length;

  // Chart 1: every status, in the fixed order (also the ones with 0 assets).
  const byStatus = ASSET_STATUSES.map((s) => assets.filter((a) => a.status === s).length);

  // Chart 2: purchase value per menu section (IT, vehicles, ...), current assets only.
  const valueBySection = SECTIONS.map((sec) => active
    .filter((a) => a.category?.section === sec.value)
    .reduce((sum, a) => sum + Number(a.purchase_cost ?? 0), 0));

  // Chart 3: number of current assets per department, biggest first.
  const deptCounts = new Map<string, number>();
  for (const a of active) {
    const name = a.department?.name ?? "No department";
    deptCounts.set(name, (deptCounts.get(name) ?? 0) + 1);
  }
  const byDepartment = [...deptCounts.entries()].sort((x, y) => y[1] - x[1]);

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
            <StatTile label="Total assets" value={active.length.toLocaleString("en-MY")} note="Not counting disposed" />
            <StatTile label="Total purchase value" value={money(totalValue)} note="Not counting disposed" />
            <StatTile label="In use" value={inUse.toLocaleString("en-MY")} note="Assigned to an employee" />
            <StatTile label="Warranty expired" value={warrantyExpired.toLocaleString("en-MY")} note="Still in the company" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Assets by status</CardTitle>
                <CardDescription>Number of assets, including disposed</CardDescription>
              </CardHeader>
              <CardContent>
                <BarChart labels={ASSET_STATUSES.map((s) => STATUS_LABELS[s])} values={byStatus} format="count"
                  ariaLabel="Bar chart of the number of assets per status" />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Asset value by section</CardTitle>
                <CardDescription>Purchase cost in {organization.currency}, not counting disposed</CardDescription>
              </CardHeader>
              <CardContent>
                <BarChart labels={SECTIONS.map((s) => s.label)} values={valueBySection} format="money"
                  currency={organization.currency} ariaLabel="Bar chart of the purchase value per asset section" />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Assets by department</CardTitle>
              <CardDescription>Number of assets, not counting disposed</CardDescription>
            </CardHeader>
            <CardContent>
              {byDepartment.length ? (
                <BarChart labels={byDepartment.map(([name]) => name)} values={byDepartment.map(([, n]) => n)}
                  format="count" ariaLabel="Bar chart of the number of assets per department" />
              ) : <p className="text-sm text-muted-foreground">No assets yet.</p>}
            </CardContent>
          </Card>
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Assets assigned to you" value={active.length.toLocaleString("en-MY")}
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
