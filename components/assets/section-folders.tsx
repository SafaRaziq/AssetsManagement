import Link from "next/link";
import { ChevronRight, Folder, List, MapPinned, Plus, Search } from "lucide-react";
import { AssetPicture } from "@/components/assets/asset-picture";
import { StatusBadge } from "@/components/assets/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DisplayPhoto } from "@/lib/asset-pages";
import type { TFunction } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import type { AssetSection, AssetStatus, SECTIONS } from "@/lib/assets";
import { cn } from "@/lib/utils";

/**
 * Building blocks of the folder view of a section (Phase 3c):
 *   IT assets  ›  Laptop  ›  Dell  ->  the Dell laptops, grouped by model
 *
 *   SectionHeader  title, breadcrumbs ("IT assets › Laptop › Dell"), buttons, search box
 *   FolderCard     one clickable folder with a count
 *   ModelGroups    the assets of one brand folder, one small table per model
 */

type Section = (typeof SECTIONS)[number];
type Crumb = { label: string; href?: string };

export async function SectionHeader({ section, title, crumbs, description, isManager }: {
  section: Section;
  title: string;
  /** Path below the section, e.g. [{ label: "Laptop", href: "..." }, { label: "Dell" }]. */
  crumbs: Crumb[];
  description: string;
  /** Managers get the New asset and Relocate buttons. */
  isManager: boolean;
}) {
  const t = await getT(); // English / Malay (lib/i18n)
  const base = `/assets/section/${section.slug}`;
  const all: Crumb[] = [{ label: t(section.label), href: base }, ...crumbs];
  return (
    <div className="grid gap-4">
      {/* Breadcrumbs: where am I in the folders? Every part except the last is a link back. */}
      <nav aria-label={t("Folders")} className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        {all.map((c, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3.5" />}
            {c.href && i < all.length - 1
              ? <Link href={c.href} className="hover:text-foreground hover:underline">{c.label}</Link>
              : <span className="font-medium text-foreground">{c.label}</span>}
          </span>
        ))}
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="text-muted-foreground">{description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={`${base}/list`}><List /> {t("List view")}</Link>
          </Button>
          {isManager && (
            <>
              <Button variant="outline" asChild>
                <Link href={`${base}/relocate`}><MapPinned /> {t("Relocate")}</Link>
              </Button>
              <Button asChild>
                <Link href={`/assets/new?section=${section.slug}`}><Plus /> {t("New asset")}</Link>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Searching leaves the folders: the results are shown in the List view. */}
      <form action={`${base}/list`} role="search" className="relative max-w-md">
        <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input name="q" placeholder={t("Search {section}: name, tag, old tag or serial", { section: t(section.label) })} className="pl-8"
          aria-label={t("Search")} />
      </form>
    </div>
  );
}

/** One folder: icon, name, number of assets and a short detail line. */
export function FolderCard({ href, name, count, detail, muted = false, menuSpace = false }: {
  href: string;
  name: string;
  count: number;
  /** e.g. "3 brands · 5 in use" */
  detail: string;
  /** Grey folder, e.g. "No brand" or an empty category. */
  muted?: boolean;
  /** Leave room on the right for the "⋯" folder menu button (components/assets/folder-menu.tsx). */
  menuSpace?: boolean;
}) {
  return (
    <Link href={href}
      className={cn("group flex items-center gap-4 rounded-xl border bg-card p-4 shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
        menuSpace && "pr-11")}>
      <Folder className={cn("size-10 shrink-0 transition-colors",
        muted ? "fill-muted text-muted-foreground" : "fill-primary/15 text-primary group-hover:fill-primary/25")} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{name}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
      <span className="rounded-full bg-muted px-2.5 py-0.5 text-sm font-medium tabular-nums">{count}</span>
    </Link>
  );
}

/** An asset row as shown inside a brand folder. */
export type FolderAsset = {
  id: string;
  asset_tag: string;
  old_tag: string | null;
  name: string;
  serial_number: string | null;
  status: AssetStatus;
  location_id: string | null;
  model: { name: string } | null;
  holder: { full_name: string; job_title: string | null } | null;
  /** A whole department holds it (shared asset). */
  held_department: { name: string } | null;
};

/** The assets of one brand folder, grouped by model: one card with a table per model. */
export async function ModelGroups({ assets, locationPath, photos, category }: {
  assets: FolderAsset[];
  /** location id -> "HQ › Open office" */
  locationPath: Map<string, string>;
  /** asset id -> its picture (own photo or a photo of the same model), see displayPhotoUrls(). */
  photos: Map<string, DisplayPhoto>;
  /** The folder's category: its icon is shown for assets without any picture. */
  category: { name: string; section: AssetSection };
}) {
  const t = await getT();
  // Group by model name; assets without a model go last under "No model".
  const groups = new Map<string, FolderAsset[]>();
  for (const a of assets) {
    const key = a.model?.name ?? "";
    groups.set(key, [...(groups.get(key) ?? []), a]);
  }
  const ordered = [...groups.entries()].sort(([x], [y]) => (x === "" ? 1 : y === "" ? -1 : x.localeCompare(y)));

  return (
    <div className="grid gap-6">
      {ordered.map(([model, rows]) => (
        <Card key={model || "none"}>
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              {/* The model's picture: the first asset of the group that has one. */}
              <AssetPicture photoUrl={rows.map((r) => photos.get(r.id)?.url).find(Boolean)}
                category={category.name} section={category.section} className="size-14 p-1" iconClassName="size-7" />
              {model || t("No model")}
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {t(rows.length === 1 ? "{n} asset" : "{n} assets", { n: rows.length })}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Asset")}</TableHead>
                  <TableHead>{t("Serial number")}</TableHead>
                  <TableHead>{t("Assigned to")}</TableHead>
                  <TableHead>{t("Location")}</TableHead>
                  <TableHead>{t("Status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <AssetPicture photoUrl={photos.get(a.id)?.url} category={category.name} section={category.section}
                          className="size-10 shrink-0 rounded-md p-0.5" iconClassName="size-5" />
                        <div>
                          <Link href={`/assets/${a.id}`} className="font-medium hover:underline">{a.name}</Link>
                          <div className="font-mono text-xs text-muted-foreground">
                            {a.asset_tag}{a.old_tag && <> · {a.old_tag}</>}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{a.serial_number ?? "—"}</TableCell>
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
                      ) : <span className="text-muted-foreground">{t("In store")}</span>}
                    </TableCell>
                    <TableCell className="max-w-48 truncate">{locationPath.get(a.location_id ?? "") ?? "—"}</TableCell>
                    <TableCell><StatusBadge status={a.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/**
 * "3 brands · 5 in use" style detail line for a folder.
 * Each part = [number, text for one, text for many], e.g. [3, "{n} brand", "{n} brands"].
 */
export function folderDetail(parts: [number, string, string][], t: TFunction): string {
  return parts.map(([n, one, many]) => t(n === 1 ? one : many, { n })).join(" · ");
}
