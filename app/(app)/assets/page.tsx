import Link from "next/link";
import { ChevronLeft, ChevronRight, ImageOff, Plus, Search } from "lucide-react";
import { StatusBadge } from "@/components/assets/status-badge";
import { selectClass } from "@/components/master-data/fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { signedPhotoUrls } from "@/lib/asset-pages";
import { ASSET_STATUSES, PAGE_SIZE, STATUS_LABELS, formatMoney, type AssetStatus } from "@/lib/assets";
import { buildLocationTree } from "@/lib/locations";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Assets" };

/**
 * The asset register: search, filters and pages.
 *
 * Search and filters are a normal GET form, so they end up in the URL
 * (/assets?q=dell&status=available&page=2). The page reads them from
 * searchParams and builds the database query. No client-side JavaScript needed,
 * and a filtered list can be bookmarked or shared.
 *
 * Staff use the same page: RLS only returns the assets assigned to them.
 */
export default async function AssetsPage({ searchParams }: PageProps<"/assets">) {
  const { organization, role } = await requireOrg();
  const params = await searchParams;
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");

  const q = one("q").trim();
  const status = ASSET_STATUSES.includes(one("status") as AssetStatus) ? (one("status") as AssetStatus) : "";
  const category = one("category");
  const department = one("department");
  const location = one("location");
  const page = Math.max(1, Number.parseInt(one("page"), 10) || 1);
  const isManager = can(role, "manageAssets");

  const supabase = await createClient();

  // --- Build the query step by step -----------------------------------------
  // count: "exact" also returns the total number of matching rows (for pages).
  let query = supabase
    .from("assets")
    .select("id, asset_tag, name, status, photo_path, purchase_cost, location_id, category:asset_categories(name), department:departments(name)",
      { count: "exact" })
    .eq("organization_id", organization.id);

  if (q) {
    // Characters with a special meaning in the filter syntax are removed.
    const term = q.replace(/[%_,()"\\*]/g, " ").trim();
    if (term) query = query.or(`name.ilike.%${term}%,asset_tag.ilike.%${term}%,serial_number.ilike.%${term}%`);
  }
  if (status) query = query.eq("status", status);
  if (isUuid(category)) query = query.eq("category_id", category);
  if (isUuid(department)) query = query.eq("department_id", department);
  if (isUuid(location)) query = query.eq("location_id", location);

  const from = (page - 1) * PAGE_SIZE;
  const { data: assets, count } = await query
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);

  // Dropdown choices for the filters (managers only; staff have few assets).
  const [categories, departments, locations, photos] = await Promise.all([
    isManager ? supabase.from("asset_categories").select("id, name").eq("organization_id", organization.id).order("name") : null,
    isManager ? supabase.from("departments").select("id, name").eq("organization_id", organization.id).order("name") : null,
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organization.id),
    signedPhotoUrls((assets ?? []).map((a) => a.photo_path)),
  ]);
  const locationTree = buildLocationTree(locations.data ?? []);
  const locationPath = new Map(locationTree.map((l) => [l.id, l.path]));

  const total = count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(q || status || category || department || location);

  /** Link to another page, keeping the current search and filters. */
  function pageHref(p: number) {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, status, category, department, location })) if (v) sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    const s = sp.toString();
    return s ? `/assets?${s}` : "/assets";
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{isManager ? "Assets" : "My assets"}</h1>
          <p className="text-muted-foreground">
            {isManager ? "Everything the organization owns." : "Assets currently assigned to you."}
          </p>
        </div>
        {isManager && (
          <Button asChild><Link href="/assets/new"><Plus /> New asset</Link></Button>
        )}
      </div>

      {/* Search + filters: a plain GET form. Submitting it changes the URL. */}
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_repeat(4,minmax(0,170px))_auto]" role="search">
        <div className="relative">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input name="q" defaultValue={q} placeholder="Search name, tag or serial number" className="pl-8"
            aria-label="Search" />
        </div>
        <select name="status" defaultValue={status} className={selectClass} aria-label="Status">
          <option value="">All statuses</option>
          {ASSET_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        {isManager && (
          <>
            <select name="category" defaultValue={category} className={selectClass} aria-label="Category">
              <option value="">All categories</option>
              {categories?.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select name="department" defaultValue={department} className={selectClass} aria-label="Department">
              <option value="">All departments</option>
              {departments?.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <select name="location" defaultValue={location} className={selectClass} aria-label="Location">
              <option value="">All locations</option>
              {locationTree.map((l) => <option key={l.id} value={l.id}>{l.path}</option>)}
            </select>
          </>
        )}
        <div className="flex gap-2">
          <Button type="submit" variant="secondary">Filter</Button>
          {filtered && <Button variant="ghost" asChild><Link href="/assets">Clear</Link></Button>}
        </div>
      </form>

      <Card>
        <CardContent>
          {assets?.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-14"><span className="sr-only">Photo</span></TableHead>
                  <TableHead>Asset</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assets.map((a) => {
                  const photo = a.photo_path ? photos.get(a.photo_path) : undefined;
                  return (
                    <TableRow key={a.id}>
                      <TableCell>
                        {photo ? (
                          // eslint-disable-next-line @next/next/no-img-element -- signed URL that expires
                          <img src={photo} alt="" className="size-10 rounded object-cover" />
                        ) : (
                          <div className="flex size-10 items-center justify-center rounded bg-muted text-muted-foreground">
                            <ImageOff className="size-4" />
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Link href={`/assets/${a.id}`} className="font-medium hover:underline">{a.name}</Link>
                        <div className="font-mono text-xs text-muted-foreground">{a.asset_tag}</div>
                      </TableCell>
                      <TableCell>{a.category?.name}</TableCell>
                      <TableCell>{a.department?.name ?? "—"}</TableCell>
                      <TableCell className="max-w-48 truncate" title={locationPath.get(a.location_id ?? "")}>
                        {locationPath.get(a.location_id ?? "") ?? "—"}
                      </TableCell>
                      <TableCell><StatusBadge status={a.status} /></TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(a.purchase_cost, organization.currency)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <p className="py-8 text-center text-muted-foreground">
              {filtered ? "No assets match your search." : isManager ? "No assets yet. Add your first one." : "No assets are assigned to you."}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>
            Showing {from + 1}–{Math.min(from + PAGE_SIZE, total)} of {total} asset{total === 1 ? "" : "s"}
          </span>
          <div className="flex items-center gap-2">
            <PageButton href={page > 1 ? pageHref(page - 1) : null} label="Previous"><ChevronLeft /> Previous</PageButton>
            <span>Page {Math.min(page, pageCount)} of {pageCount}</span>
            <PageButton href={page < pageCount ? pageHref(page + 1) : null} label="Next">Next <ChevronRight /></PageButton>
          </div>
        </div>
      )}
    </div>
  );
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/** "Previous"/"Next" link, shown disabled when there is no such page. */
function PageButton({ href, label, children }: { href: string | null; label: string; children: React.ReactNode }) {
  if (!href) return <Button variant="outline" size="sm" disabled aria-label={label}>{children}</Button>;
  return <Button variant="outline" size="sm" asChild><Link href={href} aria-label={label}>{children}</Link></Button>;
}
