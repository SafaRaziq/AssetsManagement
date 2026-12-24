import { notFound } from "next/navigation";
import { FolderGrid, FolderWithMenu } from "@/components/assets/folder-menu";
import { FolderCard, SectionHeader, folderDetail } from "@/components/assets/section-folders";
import { sectionBySlug } from "@/lib/assets";
import { getT } from "@/lib/i18n/server";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Assets" };

/**
 * One section of the register as FOLDERS, e.g. /assets/section/it:
 * one folder per category (Laptop, Desktop, ...). Opening a folder shows its
 * brands, and a brand folder shows the assets grouped by model.
 * The searchable table of the whole section is at /assets/section/it/list.
 * Administrators / ICT Officers: right-click = New folder / Rename / Delete
 * (components/assets/folder-menu.tsx).
 */
export default async function SectionFoldersPage({ params }: PageProps<"/assets/section/[section]">) {
  const { organization, role } = await requireOrg();
  if (!can(role, "viewAllAssets")) notFound(); // staff use "My assets" instead
  const section = sectionBySlug((await params).section);
  if (!section) notFound();
  const t = await getT(); // English / Malay (lib/i18n)

  const supabase = await createClient();
  const [{ data: categories }, { data: assets }] = await Promise.all([
    supabase.from("asset_categories").select("id, name, is_active")
      .eq("organization_id", organization.id).eq("section", section.value).order("name"),
    // Only the columns needed for counting.
    supabase.from("assets").select("category_id, brand_id, status, category:asset_categories!inner(section)")
      .eq("organization_id", organization.id).eq("category.section", section.value),
  ]);

  // Count per category: assets, different brands, and how many are in use.
  const folders = (categories ?? []).map((c) => {
    const rows = (assets ?? []).filter((a) => a.category_id === c.id);
    const brands = new Set(rows.map((a) => a.brand_id ?? "none"));
    return {
      ...c,
      count: rows.length,
      detail: folderDetail([[brands.size, "{n} brand", "{n} brands"], [rows.filter((a) => a.status === "in_use").length, "{n} in use", "{n} in use"]], t),
    };
  // Categories that are switched off and empty are hidden.
  }).filter((f) => f.is_active || f.count > 0);

  const canEdit = can(role, "manageMasterData");
  const cards = folders.map((f) => {
    const card = (
      <FolderCard key={f.id} href={`/assets/section/${section.slug}/folder/${f.id}`} menuSpace={canEdit}
        name={f.name} count={f.count} detail={f.count ? f.detail : t("Empty")} muted={f.count === 0} />
    );
    return canEdit
      ? <FolderWithMenu key={f.id} folder={{ kind: "category", id: f.id, name: f.name, count: f.count }}>{card}</FolderWithMenu>
      : card;
  });

  return (
    <div className="grid max-w-6xl gap-6">
      <SectionHeader section={section} title={t(section.label)} crumbs={[]} isManager={can(role, "manageAssets")}
        description={t("{n} assets in {c} categories. Open a folder to see its brands.", { n: (assets ?? []).length, c: folders.length })} />

      {canEdit ? (
        <FolderGrid kind="category" section={section.value}>{cards}</FolderGrid>
      ) : folders.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{cards}</div>
      ) : (
        <p className="rounded-lg border p-8 text-center text-muted-foreground">
          {t("No categories in {section} yet. Add them under Master data → Categories.", { section: t(section.label) })}
        </p>
      )}
    </div>
  );
}
