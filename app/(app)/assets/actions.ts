"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ASSET_FILES_BUCKET } from "@/lib/assets";
import { friendlyDbError } from "@/lib/db-errors";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { assetSchema, checkPhoto, parseCustomFields } from "@/lib/validations/asset";
import type { Json, TablesInsert } from "@/lib/types";

/**
 * Server Actions for the asset register (Phase 3).
 *
 * saveAsset (create + edit) steps:
 *   1. permission check (friendly message; RLS is the real guard)
 *   2. validate the standard fields (Zod) and the photo
 *   3. load the custom field definitions of the chosen category FROM THE
 *      DATABASE and validate the "cf_..." inputs against them
 *   4. insert or update the row (the database creates the asset tag)
 *   5. upload the photo to Storage: asset-files/{org id}/{asset id}/photo-....
 *   6. go to the asset's page
 */

const NO_PERMISSION = "Only Owners, Admins and Asset Managers can change assets.";

export async function saveAsset(_prev: FormState, formData: FormData): Promise<FormState> {
  const { organization, role } = await requireOrg();
  const values = formValues(formData);
  if (!can(role, "manageAssets")) return { error: NO_PERMISSION, values };

  // --- 2. standard fields + photo -------------------------------------------
  const parsed = assetSchema.safeParse(values);
  const photo = formData.get("photo");
  const newPhoto = photo instanceof File && photo.size > 0 ? photo : null;
  const photoError = newPhoto ? checkPhoto(newPhoto) : null;

  const supabase = await createClient();

  // --- 3. custom fields of the chosen category -------------------------------
  const categoryId = parsed.success ? parsed.data.categoryId : values.categoryId;
  const { data: definitions } = z.uuid().safeParse(categoryId).success
    ? await supabase
        .from("custom_field_definitions")
        .select("field_key, label, field_type, options, is_required")
        .eq("category_id", categoryId)
        .eq("is_active", true)
    : { data: [] };
  const custom = parseCustomFields(definitions ?? [], values);

  // Show ALL problems at once (standard fields, custom fields and photo).
  if (!parsed.success || photoError || Object.keys(custom.errors).length > 0) {
    const state = parsed.success
      ? { error: "Please fix the highlighted fields.", fieldErrors: {}, values }
      : zodErrorState(parsed.error, values)!;
    return {
      ...state,
      fieldErrors: { ...state.fieldErrors, ...custom.errors, ...(photoError ? { photo: [photoError] } : {}) },
    };
  }

  const d = parsed.data;

  // When editing, keep values of fields that are switched off (inactive) for
  // this category, so turning a field off doesn't throw its data away.
  let customFields: Record<string, Json> = custom.customFields;
  let oldPhotoPath: string | null = null;
  if (d.id) {
    const { data: existing } = await supabase
      .from("assets").select("category_id, custom_fields, photo_path").eq("id", d.id).maybeSingle();
    if (!existing) return { error: "Asset not found, or you don't have permission.", values };
    oldPhotoPath = existing.photo_path;
    if (existing.category_id === d.categoryId && existing.custom_fields && typeof existing.custom_fields === "object") {
      const activeKeys = new Set((definitions ?? []).map((f) => f.field_key));
      const kept = Object.entries(existing.custom_fields as Record<string, Json>).filter(([k]) => !activeKeys.has(k));
      customFields = { ...Object.fromEntries(kept), ...customFields };
    }
  }

  // --- 4. save the row --------------------------------------------------------
  const row = {
    name: d.name,
    category_id: d.categoryId,
    department_id: d.departmentId,
    location_id: d.locationId,
    serial_number: d.serialNumber,
    purchase_date: d.purchaseDate,
    purchase_cost: d.purchaseCost,
    supplier: d.supplier,
    warranty_expiry: d.warrantyExpiry,
    notes: d.notes,
    custom_fields: customFields,
    ...(d.status ? { status: d.status } : {}),
    ...(d.removePhoto && !newPhoto ? { photo_path: null } : {}),
  };

  const { data: saved, error } = d.id
    ? await supabase.from("assets").update(row).eq("id", d.id).select("id").maybeSingle()
    // asset_tag is required by the table but filled in by the database trigger
    // (generate_asset_tag), so the generated TypeScript type is told to trust us.
    : await supabase.from("assets")
      .insert({ ...row, organization_id: organization.id } as TablesInsert<"assets">)
      .select("id").single();

  if (error) {
    return {
      error: friendlyDbError(error, {
        foreignKey: "The chosen category, department or location no longer exists.",
        check: "An asset that is assigned to someone cannot be set to Available. Check it in first.",
      }),
      values,
    };
  }
  if (!saved) return { error: NO_PERMISSION, values };
  const assetId = saved.id;

  // --- 5. photo ---------------------------------------------------------------
  let notice = "";
  if (newPhoto) {
    const ext = newPhoto.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${organization.id}/${assetId}/photo-${Date.now()}.${ext}`;
    const upload = await supabase.storage.from(ASSET_FILES_BUCKET).upload(path, newPhoto, { contentType: newPhoto.type });
    if (upload.error) {
      notice = "?notice=photo-failed";
    } else {
      await supabase.from("assets").update({ photo_path: path }).eq("id", assetId);
    }
  }
  // Remove the old file when the photo was replaced or removed.
  if (oldPhotoPath && (newPhoto && !notice || d.removePhoto)) {
    await supabase.storage.from(ASSET_FILES_BUCKET).remove([oldPhotoPath]);
  }

  // --- 6. done ---------------------------------------------------------------
  revalidatePath("/assets", "layout");
  redirect(`/assets/${assetId}${notice}`);
}

/** Delete an asset record (Owner/Admin, for mistakes) and its photo. */
export async function deleteAsset(id: string): Promise<{ error?: string }> {
  const { role } = await requireOrg();
  if (!can(role, "deleteAssets")) return { error: "Only Owners and Admins can delete assets." };
  if (!z.uuid().safeParse(id).success) return { error: "Invalid id." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("assets").delete().eq("id", id).select("photo_path");
  if (error) return { error: friendlyDbError(error, { foreignKey: "This asset still has history records." }) };
  // RLS silently skips rows you may not delete, so 0 rows = not allowed / not found.
  if (!data?.length) return { error: "Not found, or you don't have permission." };

  const photoPath = data[0].photo_path;
  if (photoPath) await supabase.storage.from(ASSET_FILES_BUCKET).remove([photoPath]);

  revalidatePath("/assets", "layout");
  redirect("/assets");
}
