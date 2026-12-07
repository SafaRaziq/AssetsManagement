import "server-only";
import { notFound } from "next/navigation";
import { ASSET_FILES_BUCKET } from "@/lib/assets";
import { buildLocationTree } from "@/lib/locations";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

/**
 * Server helpers shared by the asset pages (Phase 3).
 */

/** Pages that create or edit assets: Owner, Admin, Asset Manager only (others get 404). */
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
  keep: { categoryId?: string; departmentId?: string | null; locationId?: string | null } = {},
) {
  const supabase = await createClient();
  const [categories, departments, locations, fields] = await Promise.all([
    supabase.from("asset_categories").select("id, name, is_active").eq("organization_id", organizationId).order("name"),
    supabase.from("departments").select("id, name, is_active").eq("organization_id", organizationId).order("name"),
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organizationId),
    supabase
      .from("custom_field_definitions")
      .select("id, category_id, field_key, label, field_type, options, is_required")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("sort_order")
      .order("label"),
  ]);

  const usable = (row: { id: string; is_active: boolean }, keepId?: string | null) => row.is_active || row.id === keepId;

  return {
    categories: (categories.data ?? [])
      .filter((c) => usable(c, keep.categoryId))
      .map((c) => ({ value: c.id, label: c.name })),
    departments: (departments.data ?? [])
      .filter((d) => usable(d, keep.departmentId))
      .map((d) => ({ value: d.id, label: d.name })),
    // Locations in tree order, shown with their full path: "HQ › Floor 2 › Room 201".
    locations: buildLocationTree(locations.data ?? [])
      .filter((l) => usable(l, keep.locationId))
      .map((l) => ({ value: l.id, label: l.path })),
    fields: fields.data ?? [],
  };
}

/**
 * Photos are in a PRIVATE bucket. To show one, we ask Storage for a signed URL:
 * a link that works for one hour only. Storage checks the RLS policy first, so
 * you only get links for photos of assets you are allowed to see.
 */
export async function signedPhotoUrls(paths: (string | null)[]): Promise<Map<string, string>> {
  const wanted = paths.filter((p): p is string => Boolean(p));
  const urls = new Map<string, string>();
  if (wanted.length === 0) return urls;

  const supabase = await createClient();
  const { data } = await supabase.storage.from(ASSET_FILES_BUCKET).createSignedUrls(wanted, 60 * 60);
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
  }
  return urls;
}
