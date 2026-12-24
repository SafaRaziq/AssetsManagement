import "server-only";
import { notFound } from "next/navigation";
import { ASSET_FILES_BUCKET, type AssetSection } from "@/lib/assets";
import { BRAND_LOGOS_BUCKET } from "@/lib/brands";
import { buildLocationTree } from "@/lib/locations";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { thumbPathOf } from "@/lib/photo-thumbs";
import { createClient } from "@/lib/supabase/server";

/**
 * Server helpers shared by the asset pages (Phase 3).
 */

/** Pages that create or edit assets: Administrator, ICT Officer only (others get 404). */
export async function requireAssetManager() {
  const current = await requireOrg();
  if (!can(current.role, "manageAssets")) notFound();
  return current;
}

/**
 * Choices for the asset form's dropdowns. Inactive master data is hidden,
 * except the value the asset already uses (so editing doesn't lose it).
 */
export async function loadAssetFormOptions(
  organizationId: string,
  keep: {
    categoryId?: string; departmentId?: string | null; locationId?: string | null;
    brandId?: string | null; modelId?: string | null;
  } = {},
  /** Only offer categories of this section (e.g. "New asset" from the IT list). */
  section?: AssetSection,
) {
  const supabase = await createClient();
  let categoryQuery = supabase.from("asset_categories").select("id, name, is_active, section")
    .eq("organization_id", organizationId).order("name");
  if (section) categoryQuery = categoryQuery.eq("section", section);

  const [categories, departments, locations, fields, brands, models, employees] = await Promise.all([
    categoryQuery,
    supabase.from("departments").select("id, name, is_active").eq("organization_id", organizationId).order("name"),
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organizationId),
    supabase
      .from("custom_field_definitions")
      .select("id, category_id, field_key, label, field_type, options, is_required")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("sort_order")
      .order("label"),
    supabase.from("brands").select("id, name, is_active, sections").eq("organization_id", organizationId).order("name"),
    supabase.from("models").select("id, brand_id, name, is_active").eq("organization_id", organizationId).order("name"),
    supabase.from("employees").select("id, full_name, job_title").eq("organization_id", organizationId)
      .eq("is_active", true).order("full_name"),
  ]);

  const usable = (row: { id: string; is_active: boolean }, keepId?: string | null) => row.is_active || row.id === keepId;

  return {
    categories: (categories.data ?? [])
      .filter((c) => usable(c, keep.categoryId))
      // The section tells the form which brands fit this category.
      .map((c) => ({ value: c.id, label: c.name, section: c.section })),
    departments: (departments.data ?? [])
      .filter((d) => usable(d, keep.departmentId))
      .map((d) => ({ value: d.id, label: d.name })),
    // Locations in tree order, shown with their full path: "HQ › Floor 2 › Room 201".
    locations: buildLocationTree(locations.data ?? [])
      .filter((l) => usable(l, keep.locationId))
      .map((l) => ({ value: l.id, label: l.path })),
    fields: fields.data ?? [],
    brands: (brands.data ?? [])
      .filter((b) => usable(b, keep.brandId))
      // Each brand remembers its sections, so the form can offer only the brands
      // of the chosen category's section (no Toyota for a laptop).
      .map((b) => ({ value: b.id, label: b.name, sections: b.sections })),
    // Each model remembers its brand, so the form can show only the chosen brand's models.
    models: (models.data ?? [])
      .filter((m) => usable(m, keep.modelId))
      .map((m) => ({ value: m.id, label: m.name, brandId: m.brand_id })),
    employees: (employees.data ?? []).map((e) => ({
      value: e.id, label: e.job_title ? `${e.full_name} — ${e.job_title}` : e.full_name,
    })),
  };
}

/**
 * Photos are in a PRIVATE bucket. To show one, we ask Storage for a signed URL:
 * a link that works for one hour only. Storage checks the RLS policy first, so
 * you only get links for photos of assets you are allowed to see.
 *
 * size "thumb" (lists): the link points to the small preview of each photo
 * (lib/photo-thumbs.ts); a photo without a preview gets the link of the full
 * photo instead. size "full" (asset page, edit page): always the full photo.
 * Returns photo path -> link (the key is always the photo's own path).
 */
export async function signedPhotoUrls(paths: (string | null)[], size: PhotoSize = "full"): Promise<Map<string, string>> {
  const wanted = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  const urls = new Map<string, string>();
  if (wanted.length === 0) return urls;

  const supabase = await createClient();
  const bucket = supabase.storage.from(ASSET_FILES_BUCKET);

  if (size === "thumb") {
    // Storage gives no link for a file that does not exist: that photo has no preview yet.
    const photoOfThumb = new Map(wanted.map((path) => [thumbPathOf(path), path]));
    const { data } = await bucket.createSignedUrls([...photoOfThumb.keys()], 60 * 60);
    for (const item of data ?? []) {
      const photo = item.path ? photoOfThumb.get(item.path) : undefined;
      if (photo && item.signedUrl) urls.set(photo, item.signedUrl);
    }
  }

  // Full photos: all of them ("full"), or only those still without a link ("thumb").
  const rest = wanted.filter((path) => !urls.has(path));
  if (rest.length === 0) return urls;
  const { data } = await bucket.createSignedUrls(rest, 60 * 60);
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
  }
  return urls;
}

/** "full" = the real photo, "thumb" = its small preview (for lists). */
export type PhotoSize = "full" | "thumb";

/** The picture of one asset: a signed URL, and whether it is the asset's OWN photo. */
export type DisplayPhoto = { url: string; own: boolean };

/**
 * The picture of each asset in a list: its own photo, or else a photo of
 * another asset of the same model (the database picks it:
 * asset_display_photos()). Assets without either are missing from the map:
 * the page then shows an icon of the category (<AssetPicture>).
 * Lists pass size "thumb" (small previews, much faster); the asset page "full".
 * Returns asset id -> picture.
 */
export async function displayPhotoUrls(assetIds: string[], size: PhotoSize = "full"): Promise<Map<string, DisplayPhoto>> {
  const result = new Map<string, DisplayPhoto>();
  if (assetIds.length === 0) return result;
  const supabase = await createClient();
  const { data } = await supabase.rpc("asset_display_photos", { p_ids: assetIds });
  const urls = await signedPhotoUrls((data ?? []).map((r) => r.photo_path), size);
  for (const row of data ?? []) {
    const url = urls.get(row.photo_path);
    if (url) result.set(row.asset_id, { url, own: row.own });
  }
  return result;
}

/**
 * Brand logos (private bucket "brand-logos"): one signed URL per logo path, valid for
 * one hour, asked for in ONE request. Returns logo path -> URL.
 */
export async function brandLogoUrls(paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const wanted = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (wanted.length === 0) return result;
  const supabase = await createClient();
  const { data } = await supabase.storage.from(BRAND_LOGOS_BUCKET).createSignedUrls(wanted, 60 * 60);
  for (const item of data ?? []) if (item.path && item.signedUrl) result.set(item.path, item.signedUrl);
  return result;
}
