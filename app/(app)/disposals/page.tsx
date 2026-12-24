import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { StatTile } from "@/components/app/stat-tile";
import { DisposalStatusBadge } from "@/components/disposals/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DISPOSAL_METHOD_LABELS, OPEN_DISPOSAL_STATUSES, type DisposalStatus } from "@/lib/disposal";
import { formatDate, formatMoney } from "@/lib/format";
import { todayIso } from "@/lib/maintenance";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Disposals" };

/** The tabs above the table, read from the URL (?show=open). */
const TABS: { value: string; label: string; statuses: DisposalStatus[] | null }[] = [
  { value: "open", label: "Open", statuses: OPEN_DISPOSAL_STATUSES },
  { value: "completed", label: "Disposed", statuses: ["completed"] },
  { value: "closed", label: "Rejected / cancelled", statuses: ["rejected", "cancelled"] },
  { value: "all", label: "All", statuses: null },
];

/**
 * Disposals overview (Phase 6). URL: /disposals?show=open
 * Top: four numbers. Bottom: the requests; click one to approve, complete or cancel it.
 * Managers, Management (viewer) and Auditors see this page; Staff get 404.
 */
export default async function DisposalsPage({ searchParams }: PageProps<"/disposals">) {
  const t = await getT(); // English / Malay (lib/i18n)
  const { organization, role } = await requireOrg();
  if (!can(role, "viewAllAssets")) notFound();
  const wanted = (await searchParams).show;
  const show = TABS.find((tab) => tab.value === wanted) ?? TABS[0];
  const year = todayIso().slice(0, 4);

  const supabase = await createClient();
  // A few hundred requests at most in a company: load them all, filter here.
  const { data } = await supabase
    .from("disposal_requests")
    .select("id, status, method, reason, estimated_value, disposal_value, disposed_on, created_at, asset:assets(id, asset_tag, name), requester:profiles!disposal_requests_requested_by_fkey(full_name)")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false });
  const all = data ?? [];
  const rows = show.statuses ? all.filter((r) => show.statuses!.includes(r.status)) : all;

  const disposedThisYear = all.filter((r) => r.status === "completed" && r.disposed_on?.startsWith(year));
  const received = disposedThisYear.reduce((sum, r) => sum + Number(r.disposal_value ?? 0), 0);
  const money = (n: number | null) => formatMoney(n, organization.currency);

  return (
    <div className="grid max-w-6xl gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("Disposals")}</h1>
          <p className="text-muted-foreground">
            {t("Assets leaving the company: requested, approved by an Administrator, then marked as disposed.")}
          </p>
        </div>
        {can(role, "manageAssets") && (
          <Button asChild><Link href="/disposals/new"><Plus /> {t("Request disposal")}</Link></Button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Waiting for approval" value={String(all.filter((r) => r.status === "pending").length)}
          note="An Administrator must approve or reject" />
        <StatTile label="Approved" value={String(all.filter((r) => r.status === "approved").length)}
          note="To be sold, donated, recycled…" />
        <StatTile label={t("Disposed in {year}", { year })} value={String(disposedThisYear.length)} note="Assets that left the company" />
        <StatTile label={t("Received in {year}", { year })} value={money(received)} note="Money from sold assets" />
      </div>

      <Card>
        <CardHeader className="gap-3">
          {/* Tabs are plain links: the choice is kept in the URL. */}
          <div className="flex flex-wrap items-center gap-2">
            {TABS.map((tab) => (
              <Link key={tab.value} href={`/disposals?show=${tab.value}`}
                className={cn("rounded-md px-3 py-1.5 text-sm",
                  show.value === tab.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
                {t(tab.label)}
              </Link>
            ))}
          </div>
          <CardDescription>{t("Click a request to see its details and what happens next.")}</CardDescription>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("No disposal requests here.")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Requested")}</TableHead>
                  <TableHead>{t("Asset")}</TableHead>
                  <TableHead>{t("Method")}</TableHead>
                  <TableHead className="hidden lg:table-cell">{t("Reason")}</TableHead>
                  <TableHead className="text-right">{t("Value")}</TableHead>
                  <TableHead>{t("Status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} className="relative">
                    <TableCell className="whitespace-nowrap">
                      {/* The link covers the whole row (after:absolute inset-0). */}
                      <Link href={`/disposals/${r.id}`} className="after:absolute after:inset-0">
                        {formatDate(r.created_at)}
                      </Link>
                      <div className="text-xs text-muted-foreground">{r.requester?.full_name}</div>
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-xs text-muted-foreground">{r.asset?.asset_tag}</span>{" "}
                      <span className="font-medium">{r.asset?.name}</span>
                    </TableCell>
                    <TableCell>{t(DISPOSAL_METHOD_LABELS[r.method])}</TableCell>
                    <TableCell className="hidden max-w-xs truncate text-muted-foreground lg:table-cell">{r.reason}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {/* Disposed: the amount received; before that: the estimate. */}
                      {r.status === "completed" ? money(r.disposal_value) : r.estimated_value === null ? "—" : `~ ${money(r.estimated_value)}`}
                    </TableCell>
                    <TableCell><DisposalStatusBadge status={r.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
