import { notFound } from "next/navigation";
import { z } from "zod";
import { FolderCard, SectionHeader, folderDetail } from "@/components/assets/section-folders";
import { sectionBySlug } from "@/lib/assets";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Assets" };

/**
 * A category folder, e.g. IT assets › Laptop: one folder per brand
 * (Dell, HP, Lenovo …) plus "No brand" for assets without one.
 * URL: /assets/section/it/folder/<category id>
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

  const { data } = await supabase.from("assets")
    .select("brand_id, model_id, status, brand:brands(name)")
    .eq("organization_id", organization.id).eq("category_id", category.id);
  const assets = data ?? [];

  // One folder per brand, A–Z, with "No brand" last.
  const byBrand = new Map<string, { name: string; rows: typeof assets }>();
  for (const a of assets) {
    const key = a.brand_id ?? "none";
    const entry = byBrand.get(key) ?? { name: a.brand?.name ?? "No brand", rows: [] };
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
        description={`${assets.length} assets from ${folders.length} ${folders.length === 1 ? "brand" : "brands"}. Open a brand to see its models.`} />

      {folders.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {folders.map(([key, f]) => {
            const models = new Set(f.rows.map((a) => a.model_id ?? "none"));
            return (
              <FolderCard key={key} href={`${base}/${key}`} name={f.name} count={f.rows.length} muted={key === "none"}
                detail={folderDetail([[models.size, "model", "models"],
                  [f.rows.filter((a) => a.status === "in_use").length, "in use", "in use"]])} />
            );
          })}
        </div>
      ) : (
        <p className="rounded-lg border p-8 text-center text-muted-foreground">No assets in {category.name} yet.</p>
      )}
    </div>
  );
}
