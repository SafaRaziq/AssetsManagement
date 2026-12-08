import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, Plus } from "lucide-react";
import { MaintenanceTable } from "@/components/maintenance/maintenance-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatMoney } from "@/lib/assets";
import {
  DUE_SOON_DAYS, MAINTENANCE_TYPES, MAINTENANCE_TYPE_LABELS, OPEN_STATUSES, addDays, todayIso,
  type MaintenanceType,
} from "@/lib/maintenance";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata = { title: "Maintenance" };

/** The tabs above the table, read from the URL (?show=open). */
const TABS = [
  { value: "open", label: "Open" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All" },
] as const;

/** How many records the table shows at most (newest first). */
const LIMIT = 200;

/**
 * Maintenance overview. URL: /maintenance?show=open&type=repair
 * Top: four numbers and the "service due" reminders. Bottom: the records.
 * Managers, viewers and auditors see this page; staff see the maintenance of
 * their own assets on each asset's page instead.
 */
export default async function MaintenancePage({ searchParams }: PageProps<"/maintenance">) {
  const { organization, role } = await requireOrg();
  if (!can(role, "viewAllAssets")) notFound();
  const params = await searchParams;
  const show = TABS.find((t) => t.value === params.show)?.value ?? "open";
  const type = MAINTENANCE_TYPES.includes(params.type as MaintenanceType) ? (params.type as MaintenanceType) : "";
  const isManager = can(role, "manageAssets");
  const today = todayIso();

  const supabase = await createClient();

  // 1. The table: records of the chosen tab and type, newest first.
  let query = supabase
    .from("maintenance_records")
    .select("id, type, status, title, description, vendor, cost, scheduled_date, started_on, completed_on, next_due_date, asset:assets(id, asset_tag, name)")
    .eq("organization_id", organization.id);
  if (show === "open") query = query.in("status", OPEN_STATUSES);
  else if (show !== "all") query = query.eq("status", show);
  if (type) query = query.eq("type", type);
  const { data: records } = await query
    .order("created_at", { ascending: false })
    .limit(LIMIT);

  // 2. For the numbers and reminders: a few columns of ALL records.
  const { data: all } = await supabase
    .from("maintenance_records")
    .select("asset_id, status, cost, completed_on, next_due_date, created_at, asset:assets(id, asset_tag, name, status)")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false });
  const rows = all ?? [];

  const year = today.slice(0, 4);
  const openCount = rows.filter((r) => OPEN_STATUSES.includes(r.status)).length;
  const inProgress = rows.filter((r) => r.status === "in_progress").length;
  const costThisYear = rows
    .filter((r) => r.status === "completed" && r.completed_on?.startsWith(year))
    .reduce((sum, r) => sum + Number(r.cost ?? 0), 0);

  // Reminders: per asset, the NEWEST record that has a "next service due" date.
  // It is a reminder when that date is within DUE_SOON_DAYS (or already passed),
  // the asset still exists in the company, and no job is open for it yet.
  const hasOpenJob = new Set(rows.filter((r) => OPEN_STATUSES.includes(r.status)).map((r) => r.asset_id));
  const seen = new Set<string>();
  const dueSoon = [];
  for (const r of rows) {
    if (!r.next_due_date || r.status === "cancelled" || seen.has(r.asset_id)) continue;
    seen.add(r.asset_id); // rows are newest first, so later ones for this asset are older
    if (r.next_due_date <= addDays(today, DUE_SOON_DAYS) && !hasOpenJob.has(r.asset_id)
        && r.asset && r.asset.status !== "disposed") {
      dueSoon.push({ ...r, asset: r.asset });
    }
  }
  dueSoon.sort((a, b) => a.next_due_date!.localeCompare(b.next_due_date!));

  const tabHref = (tab: string) => `/maintenance?show=${tab}${type ? `&type=${type}` : ""}`;

  return (
    <div className="grid max-w-6xl gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Maintenance</h1>
          <p className="text-muted-foreground">Scheduled services and repairs of all company assets.</p>
        </div>
        {isManager && (
          <Button asChild><Link href="/maintenance/new?back=list"><Plus /> New record</Link></Button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Open jobs" value={String(openCount)} note="Scheduled or in progress" />
        <StatTile label="In progress" value={String(inProgress)} note="Assets in the workshop now" />
        <StatTile label={`Cost in ${year}`} value={formatMoney(costThisYear, organization.currency)} note="Completed jobs this year" />
        <StatTile label="Service due" value={String(dueSoon.length)} note={`Within ${DUE_SOON_DAYS} days or overdue`} />
      </div>

      {dueSoon.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400" /> Service due
            </CardTitle>
            <CardDescription>From the &quot;next service due&quot; date of the latest record of each asset.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm">
              {dueSoon.map((r) => (
                <li key={r.asset_id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link href={`/assets/${r.asset.id}`} className="hover:underline">
                    <span className="font-mono text-xs text-muted-foreground">{r.asset.asset_tag}</span> {r.asset.name}
                  </Link>
                  <span className={cn(r.next_due_date! < today ? "font-medium text-destructive" : "text-muted-foreground")}>
                    {r.next_due_date! < today ? "Overdue since" : "Due"} {formatDate(r.next_due_date)}
                  </span>
                  {isManager && (
                    <Link href={`/maintenance/new?asset=${r.asset.id}&type=scheduled&back=list`}
                      className="text-primary hover:underline">Schedule service</Link>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="gap-3">
          {/* Tabs and the type filter are plain links: the choice is kept in the URL. */}
          <div className="flex flex-wrap items-center gap-2">
            {TABS.map((t) => (
              <Link key={t.value} href={tabHref(t.value)}
                className={cn("rounded-md px-3 py-1.5 text-sm",
                  show === t.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
                {t.label}
              </Link>
            ))}
            <span className="mx-2 h-5 w-px bg-border" aria-hidden />
            {[{ value: "", label: "All types" }, ...MAINTENANCE_TYPES.map((t) => ({ value: t, label: MAINTENANCE_TYPE_LABELS[t] }))]
              .map((t) => (
                <Link key={t.value} href={`/maintenance?show=${show}${t.value ? `&type=${t.value}` : ""}`}
                  className={cn("rounded-md px-3 py-1.5 text-sm",
                    type === t.value ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted")}>
                  {t.label}
                </Link>
              ))}
          </div>
          {(records?.length ?? 0) >= LIMIT && (
            <CardDescription>Showing the newest {LIMIT} records.</CardDescription>
          )}
        </CardHeader>
        <CardContent>
          <MaintenanceTable records={records ?? []} currency={organization.currency} showAsset
            canEdit={isManager} canDelete={can(role, "deleteAssets")} back="list" />
        </CardContent>
      </Card>
    </div>
  );
}

/** One headline number with a label above and a short note below. */
function StatTile({ label, value, note }: { label: string; value: string; note: string }) {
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
