import { notFound } from "next/navigation";
import { z } from "zod";
import { FolderGrid, FolderWithMenu } from "@/components/assets/folder-menu";
import { FolderCard, SectionHeader, folderDetail } from "@/components/assets/section-folders";
import { sectionBySlug } from "@/lib/assets";
import { getT } from "@/lib/i18n/server";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Assets" };

/**
 * A category folder, e.g. IT assets › Laptop: one folder per brand
 * (Dell, HP, Lenovo …) plus "No brand" for assets without one.
 * URL: /assets/section/it/folder/<category id>
 *
 * Administrators / ICT Officers can right-click (or use "⋯"): Rename, Delete
 * (= move the assets to another brand), and on the empty space New folder
 * (= a new brand). A brand of this section that NO asset uses yet shows as an
 * empty folder, so a new folder appears straight away (components/assets/folder-menu.tsx).
 */
export default async function CategoryFolderPage({ params }: PageProps<"/assets/section/[section]/folder/[category]">) {
  const { organization, role } = await requireOrg();
  if (!can(role, "viewAllAssets")) notFound();
  const { section: slug, category: categoryId } = await params;
  const section = sectionBySlug(slug);
  if (!section || !z.uuid().safeParse(categoryId).success) notFound();

  const supabase = await createClient();
  const { data: category } = await supabase.from("asset_categories").select("id, name")
    .eq("organization_id", organization.id).eq("id", categoryId).eq("section", section.value).maybeSingle();
  if (!category) notFound();
  const t = await getT(); // English / Malay (lib/i18n)

  const canEdit = can(role, "manageMasterData");
  const [{ data }, { data: sectionBrands }, { data: usedBrands }] = await Promise.all([
    supabase.from("assets")
      .select("brand_id, model_id, status, brand:brands(name)")
      .eq("organization_id", organization.id).eq("category_id", category.id),
    // Brands of this section (suggestions when moving, and the empty "new" folders).
    canEdit
      ? supabase.from("brands").select("id, name").eq("organization_id", organization.id)
          .contains("sections", [section.value]).order("name")
      : Promise.resolve({ data: [] }),
    // Which brands any asset uses (a brand nobody uses is shown as an empty folder).
    canEdit
      ? supabase.from("assets").select("brand_id").eq("organization_id", organization.id).not("brand_id", "is", null)
      : Promise.resolve({ data: [] }),
  ]);
  const assets = data ?? [];
  const inUse = new Set((usedBrands ?? []).map((a) => a.brand_id));
  const emptyBrands = (sectionBrands ?? []).filter((b) => !inUse.has(b.id));

  // One folder per brand, A–Z, with "No brand" last.
  const byBrand = new Map<string, { name: string; rows: typeof assets }>();
  for (const a of assets) {
    const key = a.brand_id ?? "none";
    const entry = byBrand.get(key) ?? { name: a.brand?.name ?? t("No brand"), rows: [] };
    entry.rows.push(a);
    byBrand.set(key, entry);
  }
  const folders = [...byBrand.entries()]
    .sort(([kx, x], [ky, y]) => (kx === "none" ? 1 : ky === "none" ? -1 : x.name.localeCompare(y.name)));

  const base = `/assets/section/${section.slug}/folder/${category.id}`;

  return (
    <div className="grid max-w-6xl gap-6">
      <SectionHeader section={section} title={category.name} crumbs={[{ label: category.name }]}
        isManager={can(role, "manageAssets")}
        description={t(folders.length === 1 ? "{n} assets from {b} brand. Open a brand to see its models." : "{n} assets from {b} brands. Open a brand to see its models.", { n: assets.length, b: folders.length })} />

      {canEdit ? (
        <FolderGrid kind="brand" section={section.value}>
          {folders.map(([key, f]) => {
            const models = new Set(f.rows.map((a) => a.model_id ?? "none"));
            return (
              <FolderWithMenu key={key} brandNames={(sectionBrands ?? []).map((b) => b.name)}
                folder={{ kind: "brand", brandId: key === "none" ? null : key, categoryId: category.id, name: f.name, count: f.rows.length }}>
                <FolderCard href={`${base}/${key}`} name={f.name} count={f.rows.length} muted={key === "none"} menuSpace
                  detail={folderDetail([[models.size, "{n} model", "{n} models"],
                    [f.rows.filter((a) => a.status === "in_use").length, "{n} in use", "{n} in use"]], t)} />
              </FolderWithMenu>
            );
          })}
          {emptyBrands.map((b) => (
            <FolderWithMenu key={b.id} folder={{ kind: "brand", brandId: b.id, categoryId: category.id, name: b.name, count: 0 }}>
              <FolderCard href={`${base}/${b.id}`} name={b.name} count={0} muted menuSpace detail={t("Empty · new brand")} />
            </FolderWithMenu>
          ))}
        </FolderGrid>
      ) : folders.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {folders.map(([key, f]) => {
            const models = new Set(f.rows.map((a) => a.model_id ?? "none"));
            return (
              <FolderCard key={key} href={`${base}/${key}`} name={f.name} count={f.rows.length} muted={key === "none"}
                detail={folderDetail([[models.size, "{n} model", "{n} models"],
                  [f.rows.filter((a) => a.status === "in_use").length, "{n} in use", "{n} in use"]], t)} />
            );
          })}
        </div>
      ) : (
        <p className="rounded-lg border p-8 text-center text-muted-foreground">{t("No assets in {name} yet.", { name: category.name })}</p>
      )}
    </div>
  );
}
