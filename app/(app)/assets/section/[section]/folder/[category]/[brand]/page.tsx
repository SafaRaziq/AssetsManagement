import { notFound } from "next/navigation";
import { z } from "zod";
import { ModelGroups, SectionHeader } from "@/components/assets/section-folders";
import { displayPhotoUrls } from "@/lib/asset-pages";
import { sectionBySlug } from "@/lib/assets";
import { buildLocationTree } from "@/lib/locations";
import { getT } from "@/lib/i18n/server";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Assets" };

/**
 * A brand folder, e.g. IT assets › Laptop › HP: every HP laptop, grouped by
 * model (ProBook 440 G10, EliteBook 840 G10 …).
 * URL: /assets/section/it/folder/<category id>/<brand id>   ("none" = no brand)
 */
export default async function BrandFolderPage({ params }: PageProps<"/assets/section/[section]/folder/[category]/[brand]">) {
  const { organization, role } = await requireOrg();
  if (!can(role, "viewAllAssets")) notFound();
  const { section: slug, category: categoryId, brand: brandId } = await params;
  const section = sectionBySlug(slug);
  const noBrand = brandId === "none";
  if (!section || !z.uuid().safeParse(categoryId).success || (!noBrand && !z.uuid().safeParse(brandId).success)) notFound();

  const supabase = await createClient();
  const t = await getT(); // English / Malay (lib/i18n)
  const [{ data: category }, { data: brand }] = await Promise.all([
    supabase.from("asset_categories").select("id, name")
      .eq("organization_id", organization.id).eq("id", categoryId).eq("section", section.value).maybeSingle(),
    noBrand ? { data: { name: t("No brand") } }
      : supabase.from("brands").select("name").eq("organization_id", organization.id).eq("id", brandId).maybeSingle(),
  ]);
  if (!category || !brand) notFound();

  let query = supabase.from("assets")
    .select("id, asset_tag, old_tag, name, serial_number, status, location_id, model:models(name), holder:employees(full_name, job_title), held_department:departments!assets_assigned_department_fk(name)")
    .eq("organization_id", organization.id)
    .eq("category_id", category.id);
  query = noBrand ? query.is("brand_id", null) : query.eq("brand_id", brandId);
  const [{ data: assets }, { data: locations }] = await Promise.all([
    query.order("asset_tag"),
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organization.id),
  ]);
  const locationPath = new Map(buildLocationTree(locations ?? []).map((l) => [l.id, l.path]));
  // Own photo, else a photo of the same model.
  const photos = await displayPhotoUrls((assets ?? []).map((a) => a.id), "thumb");

  return (
    <div className="grid max-w-6xl gap-6">
      <SectionHeader section={section} title={`${brand.name} · ${category.name}`}
        crumbs={[{ label: category.name, href: `/assets/section/${section.slug}/folder/${category.id}` }, { label: brand.name }]}
        isManager={can(role, "manageAssets")}
        description={t("{n} assets, grouped by model.", { n: assets?.length ?? 0 })} />

      {assets?.length ? (
        <ModelGroups assets={assets} locationPath={locationPath} photos={photos}
          category={{ name: category.name, section: section.value }} />
      ) : (
        <p className="rounded-lg border p-8 text-center text-muted-foreground">{t("No assets in this folder.")}</p>
      )}
    </div>
  );
}
