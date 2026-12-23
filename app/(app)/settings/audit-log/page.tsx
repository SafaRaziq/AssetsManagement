import Link from "next/link";
import { notFound } from "next/navigation";
import { FileSpreadsheet, FileText, ShieldCheck } from "lucide-react";
import { AuditEntry } from "@/components/audit/audit-entry";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ACTION_LABELS, AUDIT_AREAS, AUDIT_PAGE_SIZE, auditQuery, parseAuditFilters, resolveNames, type AuditFilters,
} from "@/lib/audit-log";
import { formatNumber } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Audit log" };

// Same look as selectClass in components/master-data/fields.tsx. (That file is a
// Client Component module, so a Server Component like this page cannot read its strings.)
const selectClass = "h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30";

/** The filters as a URL query (empty ones left out). */
function toQuery(f: AuditFilters, extra: Record<string, string> = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, ...extra })) if (v) q.set(k, v);
  return q.toString();
}

/**
 * Audit log (Phase 10): every change in the system, newest first.
 * URL: /settings/audit-log?from=&to=&who=&area=&action=&q=&asset=&page=
 *
 * Only Administrators and Auditors (permission "viewAuditLog"); the database
 * enforces the same rule with RLS. Nobody can change a line: the page only reads.
 */
export default async function AuditLogPage({ searchParams }: PageProps<"/settings/audit-log">) {
  const { organization, role } = await requireOrg();
  if (!can(role, "viewAuditLog")) notFound();
  const t = await getT();

  const params = await searchParams;
  const filters = parseAuditFilters(params);
  const page = Math.max(1, Number(params.page) || 1);
  const from = (page - 1) * AUDIT_PAGE_SIZE;

  const supabase = await createClient();
  const [{ data: rows, count, error }, { data: members }, { data: asset }] = await Promise.all([
    auditQuery(supabase, organization.id, filters, true)
      .order("occurred_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + AUDIT_PAGE_SIZE - 1),
    // People for the "Who" filter.
    supabase
      .from("organization_members")
      .select("user_id, profile:profiles!organization_members_user_id_fkey(full_name, email)")
      .eq("organization_id", organization.id),
    filters.asset
      ? supabase.from("assets").select("asset_tag, name").eq("id", filters.asset).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (error) throw new Error(error.message);
  const names = await resolveNames(supabase, rows ?? []);
  const people = (members ?? [])
    .map((m) => ({ id: m.user_id, name: m.profile?.full_name || m.profile?.email || "Unknown" }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
  const query = toQuery(filters);
  const exportHref = (format: "csv" | "xlsx") => `/settings/audit-log/export?format=${format}${query ? `&${query}` : ""}`;

  const select = (name: keyof AuditFilters, label: string, options: { value: string; label: string }[], all: string) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`a-${name}`} className="text-xs text-muted-foreground">{label}</Label>
      {/* key: a select keeps the chosen value after the page reloads (see master-data/fields.tsx) */}
      <select key={filters[name]} id={`a-${name}`} name={name} defaultValue={filters[name]} className={`${selectClass} min-w-36`}>
        <option value="">{all}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );

  return (
    <div className="grid min-w-0 max-w-5xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <ShieldCheck className="size-6 text-primary" /> {t("Audit log")}
          </h1>
          <p className="text-muted-foreground">
            {t("Who changed what, and when. Written automatically by the database; nobody can edit or delete it.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild><a href={exportHref("xlsx")}><FileSpreadsheet /> Excel</a></Button>
          <Button variant="outline" asChild><a href={exportHref("csv")}><FileText /> CSV</a></Button>
        </div>
      </div>

      {/* A plain GET form: the filters go into the URL (works without JavaScript). */}
      <form className="flex flex-wrap items-end gap-3" action="/settings/audit-log">
        <div className="grid gap-1.5">
          <Label htmlFor="a-q" className="text-xs text-muted-foreground">{t("Search")}</Label>
          <Input id="a-q" name="q" defaultValue={filters.q} placeholder={t("Asset tag, name, person…")} className="w-56" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="a-from" className="text-xs text-muted-foreground">{t("From")}</Label>
          <Input id="a-from" type="date" name="from" defaultValue={filters.from} className="w-40" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="a-to" className="text-xs text-muted-foreground">{t("To")}</Label>
          <Input id="a-to" type="date" name="to" defaultValue={filters.to} className="w-40" />
        </div>
        {select("who", t("Who"), [{ value: "system", label: t("System") }, ...people.map((p) => ({ value: p.id, label: p.name }))], t("Everyone"))}
        {select("area", t("Area"), AUDIT_AREAS.map((a) => ({ value: a.value, label: t(a.label) })), t("All areas"))}
        {select("action", t("Action"), Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label: t(label) })), t("All actions"))}
        {filters.asset && <input type="hidden" name="asset" value={filters.asset} />}
        <Button type="submit">{t("Apply")}</Button>
        {query && <Button variant="ghost" asChild><Link href="/settings/audit-log">{t("Clear")}</Link></Button>}
      </form>

      {asset && (
        <p className="text-sm">
          {t("Only changes about")} <Link href={`/assets/${filters.asset}`} className="font-medium text-primary hover:underline">
            {asset.asset_tag} · {asset.name}</Link>
        </p>
      )}

      <Card>
        <CardContent className="divide-y">
          <p className="pb-3 text-sm text-muted-foreground">
            {t("{n} changes", { n: formatNumber(total) })}
            {pages > 1 && <> · {t("page {page} of {pages}", { page, pages })}</>}
          </p>
          {(rows ?? []).length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">{t("No changes found.")}</p>}
          {(rows ?? []).map((row) => <AuditEntry key={row.id} row={row} names={names} t={t} />)}
        </CardContent>
      </Card>

      {pages > 1 && (
        <nav className="flex items-center justify-between gap-2" aria-label={t("Pages")}>
          <Button variant="outline" asChild={page > 1} disabled={page <= 1}>
            {page > 1 ? <Link href={`/settings/audit-log?${toQuery(filters, { page: String(page - 1) })}`}>{t("Newer")}</Link> : <span>{t("Newer")}</span>}
          </Button>
          <span className="text-sm text-muted-foreground">{page} / {pages}</span>
          <Button variant="outline" asChild={page < pages} disabled={page >= pages}>
            {page < pages ? <Link href={`/settings/audit-log?${toQuery(filters, { page: String(page + 1) })}`}>{t("Older")}</Link> : <span>{t("Older")}</span>}
          </Button>
        </nav>
      )}
    </div>
  );
}
