import Link from "next/link";
import { ChevronLeft, ChevronRight, FileUp, Folder, MapPinned, Plus, Printer, Search } from "lucide-react";
import { AssetPicture } from "@/components/assets/asset-picture";
import { StatusBadge } from "@/components/assets/status-badge";
import { SelectAllCheckbox } from "@/components/labels/select-all-checkbox";
import { selectClass } from "@/components/master-data/fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { displayPhotoUrls } from "@/lib/asset-pages";
import { ASSET_STATUSES, PAGE_SIZE, SECTIONS, STATUS_LABELS, type AssetStatus } from "@/lib/assets";
import { getT } from "@/lib/i18n/server";
import { buildLocationTree } from "@/lib/locations";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";

/**
 * The asset list, shared by "All assets" (/assets) and the List view of each
 * section (/assets/section/it/list, ...): search, filters and pages. (A section's
 * main page shows folders: components/assets/section-folders.tsx.)
 *
 * Search and filters are a normal GET form, so they end up in the URL
 * (/assets?q=dell&status=available&page=2). The page reads them from
 * searchParams and builds the database query. No client-side JavaScript needed,
 * and a filtered list can be bookmarked or shared.
 *
 * Staff use the same page: RLS only returns the assets assigned to them.
 * Viewers and auditors see everything, but without the New asset / Relocate buttons.
 */
type Props = {
  /** The URL's search parameters (?q=...&status=...&page=...). */
  params: Record<string, string | string[] | undefined>;
  /** Show only one section (IT, vehicles, ...); undefined = all assets. */
  section?: (typeof SECTIONS)[number];
};

/** id of the "print labels" form; the tick boxes in the rows point to it. */
const LABEL_FORM = "print-labels";

export async function AssetList({ params, section }: Props) {
  const { organization, role } = await requireOrg();
  const t = await getT(); // English / Malay (lib/i18n)
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");

  const q = one("q").trim();
  const status = ASSET_STATUSES.includes(one("status") as AssetStatus) ? (one("status") as AssetStatus) : "";
  const category = one("category");
  const department = one("department");
  const location = one("location");
  const page = Math.max(1, Number.parseInt(one("page"), 10) || 1);
  const isManager = can(role, "manageAssets"); // may add and relocate
  const seesAll = can(role, "viewAllAssets"); // the whole register, not just "My assets"
  const basePath = section ? `/assets/section/${section.slug}/list` : "/assets";

  const supabase = await createClient();

  // --- Build the query step by step -----------------------------------------
  // count: "exact" also returns the total number of matching rows (for pages).
  let query = supabase
    .from("assets")
    // "!inner" = only assets that HAVE a category row matching the filters below,
    // which lets us filter on the category's section.
    .select("id, asset_tag, old_tag, name, status, photo_path, location_id, category:asset_categories!inner(name, section), brand:brands(name), model:models(name), holder:employees(full_name, job_title), held_department:departments!assets_assigned_department_fk(name)",
      { count: "exact" })
    .eq("organization_id", organization.id);
  if (section) query = query.eq("category.section", section.value);

  if (q) {
    // Characters with a special meaning in the filter syntax are removed.
    const term = q.replace(/[%_,()"\\*]/g, " ").trim();
    if (term) {
      query = query.or(
        `name.ilike.%${term}%,asset_tag.ilike.%${term}%,old_tag.ilike.%${term}%,serial_number.ilike.%${term}%`);
    }
  }
  if (status) query = query.eq("status", status);
  if (isUuid(category)) query = query.eq("category_id", category);
  if (isUuid(department)) query = query.eq("department_id", department);
  if (isUuid(location)) query = query.eq("location_id", location);

  const from = (page - 1) * PAGE_SIZE;
  const { data: assets, count } = await query
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);

  // Dropdown choices for the filters (not for staff: they have few assets).
  const [categories, departments, locations, photos] = await Promise.all([
    seesAll
      ? (section
        ? supabase.from("asset_categories").select("id, name").eq("organization_id", organization.id).eq("section", section.value).order("name")
        : supabase.from("asset_categories").select("id, name").eq("organization_id", organization.id).order("name"))
      : null,
    seesAll ? supabase.from("departments").select("id, name").eq("organization_id", organization.id).order("name") : null,
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organization.id),
    // Own photo, else a photo of the same model (see displayPhotoUrls).
    displayPhotoUrls((assets ?? []).map((a) => a.id), "thumb"),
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
    return s ? `${basePath}?${s}` : basePath;
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t(section ? section.label : seesAll ? "All assets" : "My assets")}</h1>
          <p className="text-muted-foreground">
            {!seesAll ? t("Assets currently assigned to you.")
              : section ? t("Every asset in the {section} section.", { section: t(section.label) }) : t("Everything the company owns.")}
          </p>
        </div>
        {(isManager || section) && (
          <div className="flex flex-wrap gap-2">
            {section && (
              <Button variant="outline" asChild>
                <Link href={`/assets/section/${section.slug}`}><Folder /> {t("Folder view")}</Link>
              </Button>
            )}
            {isManager && section && (
              <Button variant="outline" asChild>
                <Link href={`/assets/section/${section.slug}/relocate`}><MapPinned /> {t("Relocate")}</Link>
              </Button>
            )}
            {/* Bulk import (many assets from Excel / CSV): only on the full list, not in the sidebar. */}
            {isManager && !section && (
              <Button variant="outline" asChild>
                <Link href="/assets/import"><FileUp /> {t("Import")}</Link>
              </Button>
            )}
            {isManager && (
              <Button asChild>
                <Link href={section ? `/assets/new?section=${section.slug}` : "/assets/new"}><Plus /> {t("New asset")}</Link>
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Search + filters: a plain GET form. Submitting it changes the URL. */}
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_repeat(4,minmax(0,170px))_auto]" role="search">
        <div className="relative">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input name="q" defaultValue={q} placeholder={t("Search name, tag, old tag or serial")} className="pl-8"
            aria-label={t("Search")} />
        </div>
        <select name="status" defaultValue={status} className={selectClass} aria-label={t("Status")}>
          <option value="">{t("All statuses")}</option>
          {ASSET_STATUSES.map((s) => <option key={s} value={s}>{t(STATUS_LABELS[s])}</option>)}
        </select>
        {seesAll && (
          <>
            <select name="category" defaultValue={category} className={selectClass} aria-label={t("Category")}>
              <option value="">{t("All categories")}</option>
              {categories?.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select name="department" defaultValue={department} className={selectClass} aria-label={t("Department")}>
              <option value="">{t("All departments")}</option>
              {departments?.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <select name="location" defaultValue={location} className={selectClass} aria-label={t("Location")}>
              <option value="">{t("All locations")}</option>
              {locationTree.map((l) => <option key={l.id} value={l.id}>{l.path}</option>)}
            </select>
          </>
        )}
        <div className="flex gap-2">
          <Button type="submit" variant="secondary">{t("Filter")}</Button>
          {filtered && <Button variant="ghost" asChild><Link href={basePath}>{t("Clear")}</Link></Button>}
        </div>
      </form>

      {/* Label printing (managers): the row tick boxes belong to this form through
          form="print-labels", so the form can sit here, outside the table. Submitting it
          opens /print/labels?ids=...&ids=... */}
      {isManager && assets && assets.length > 0 && (
        <form id={LABEL_FORM} action="/print/labels" className="-mb-3 flex flex-wrap items-center justify-end gap-2">
          <span className="text-sm text-muted-foreground">{t("Tick assets, then")}</span>
          <Button type="submit" size="sm" variant="outline" name="type" value="qr"><Printer /> {t("Print QR labels")}</Button>
          <Button type="submit" size="sm" variant="outline" name="type" value="serial"><Printer /> {t("Print serial stickers")}</Button>
        </form>
      )}

      <Card>
        <CardContent>
          {assets?.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  {isManager && <TableHead className="w-8"><SelectAllCheckbox formId={LABEL_FORM} /></TableHead>}
                  <TableHead className="w-14"><span className="sr-only">{t("Photo")}</span></TableHead>
                  <TableHead>{t("Asset")}</TableHead>
                  <TableHead>{t("Category")}</TableHead>
                  <TableHead>{t("Brand / model")}</TableHead>
                  <TableHead>{t("Assigned to")}</TableHead>
                  <TableHead>{t("Location")}</TableHead>
                  <TableHead>{t("Status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assets.map((a) => {
                  const photo = photos.get(a.id);
                  return (
                    <TableRow key={a.id}>
                      {isManager && (
                        <TableCell>
                          <input type="checkbox" form={LABEL_FORM} name="ids" value={a.id}
                            aria-label={t("Tick {tag}", { tag: a.asset_tag })} className="size-4 accent-primary" />
                        </TableCell>
                      )}
                      <TableCell>
                        <AssetPicture photoUrl={photo?.url} category={a.category?.name} section={a.category?.section}
                          className="size-10 rounded-md p-0.5" iconClassName="size-5" />
                      </TableCell>
                      <TableCell>
                        <Link href={`/assets/${a.id}`} className="font-medium hover:underline">{a.name}</Link>
                        <div className="font-mono text-xs text-muted-foreground">
                          {a.asset_tag}{a.old_tag && <> · {a.old_tag}</>}
                        </div>
                      </TableCell>
                      <TableCell>{a.category?.name}</TableCell>
                      <TableCell>{[a.brand?.name, a.model?.name].filter(Boolean).join(" ") || "—"}</TableCell>
                      <TableCell>
                        {a.holder ? (
                          <>
                            <div>{a.holder.full_name}</div>
                            {a.holder.job_title && <div className="text-xs text-muted-foreground">{a.holder.job_title}</div>}
                          </>
                        ) : a.held_department ? (
                          // A whole department holds it (shared printer, Wi-Fi, TV...).
                          <>
                            <div>{a.held_department.name}</div>
                            <div className="text-xs text-muted-foreground">{t("Shared")}</div>
                          </>
                        ) : "—"}
                      </TableCell>
                      <TableCell className="max-w-48 truncate" title={locationPath.get(a.location_id ?? "")}>
                        {locationPath.get(a.location_id ?? "") ?? "—"}
                      </TableCell>
                      <TableCell><StatusBadge status={a.status} /></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <p className="py-8 text-center text-muted-foreground">
              {t(filtered ? "No assets match your search." : isManager ? "No assets yet. Add your first one." : seesAll ? "No assets yet." : "No assets are assigned to you.")}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>
            {t("Showing {a}–{b} of {n} assets", { a: from + 1, b: Math.min(from + PAGE_SIZE, total), n: total })}
          </span>
          <div className="flex items-center gap-2">
            <PageButton href={page > 1 ? pageHref(page - 1) : null} label={t("Previous")}><ChevronLeft /> {t("Previous")}</PageButton>
            <span>{t("Page {a} of {b}", { a: Math.min(page, pageCount), b: pageCount })}</span>
            <PageButton href={page < pageCount ? pageHref(page + 1) : null} label={t("Next")}>{t("Next")} <ChevronRight /></PageButton>
          </div>
        </div>
      )}
    </div>
  );
}

/** "Previous"/"Next" link, shown disabled when there is no such page. */
function PageButton({ href, label, children }: { href: string | null; label: string; children: React.ReactNode }) {
  if (!href) return <Button variant="outline" size="sm" disabled aria-label={label}>{children}</Button>;
  return <Button variant="outline" size="sm" asChild><Link href={href} aria-label={label}>{children}</Link></Button>;
}
