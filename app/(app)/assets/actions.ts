"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ASSET_FILES_BUCKET } from "@/lib/assets";
import { friendlyDbError } from "@/lib/db-errors";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { makeThumbnail, thumbPathOf } from "@/lib/photo-thumbs";
import { createClient } from "@/lib/supabase/server";
import { assetSchema, checkPhoto, parseCustomFields, relocateSchema } from "@/lib/validations/asset";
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
 *   5. (new asset only) hand it to an employee with relocate_asset()
 *   6. upload the photo to Storage: asset-files/{org id}/{asset id}/photo-....
 *      plus a small preview of it for the lists (photo-....thumb.webp)
 *   7. go to the asset's page
 */

const NO_PERMISSION = "Only Administrators and ICT Officers can change assets.";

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

  // The brand must belong to the category's section (no "Toyota" laptop). The form
  // only offers fitting brands; this check also catches requests that skip the form.
  if (d.brandId) {
    const [{ data: brand }, { data: category }] = await Promise.all([
      supabase.from("brands").select("sections").eq("id", d.brandId).maybeSingle(),
      supabase.from("asset_categories").select("section").eq("id", d.categoryId).maybeSingle(),
    ]);
    const { data: current } = d.id
      ? await supabase.from("assets").select("brand_id").eq("id", d.id).maybeSingle()
      : { data: null };
    // An asset that already had this brand may keep it (old data).
    if (brand && category && !brand.sections.includes(category.section) && current?.brand_id !== d.brandId) {
      return {
        error: "Please fix the highlighted fields.",
        fieldErrors: { brandId: ["This brand is not used in this section. Choose another brand."] },
        values,
      };
    }
  }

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
    old_tag: d.oldTag,
    brand_id: d.brandId,
    model_id: d.brandId ? d.modelId : null,
    purchase_date: d.purchaseDate,
    purchase_cost: d.purchaseCost,
    supplier: d.supplier,
    warranty_expiry: d.warrantyExpiry,
    notes: d.notes,
    custom_fields: customFields,
    requestable: d.requestable,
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
        foreignKey: "The chosen category, department, location, brand or model doesn't fit (does the model belong to the brand?).",
        check: "“Available” is only for assets nobody holds, “In use” only for assets a person or a department holds. Use Relocate to change who holds it.",
      }),
      values,
    };
  }
  if (!saved) return { error: NO_PERMISSION, values };
  const assetId = saved.id;

  // --- 5. new asset handed out straight away? Same function as "Relocate",
  //        so it also appears in the asset's history. The holder can be a person or a department.
  let notice = "";
  const { employeeId: newPerson, departmentId: newDepartment } = d.assignHolder;
  if (!d.id && (newPerson || newDepartment)) {
    const { error: moveError } = await supabase.rpc("relocate_asset", {
      p_asset_id: assetId,
      p_to_employee_id: newPerson as string,         // null when a department gets it
      p_to_department_id: newDepartment ?? undefined, // the whole department (shared asset)
      p_to_location_id: d.locationId as string, // null = no location (generated type is too strict)
      p_moved_at: d.assignedAt ?? undefined,
      p_reason: "Assigned when the asset was registered",
    });
    if (moveError) notice = `?notice=${encodeURIComponent("assign-failed")}`;
  }

  // --- 6. photo ---------------------------------------------------------------
  if (newPhoto) {
    const ext = newPhoto.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${organization.id}/${assetId}/photo-${Date.now()}.${ext}`;
    const upload = await supabase.storage.from(ASSET_FILES_BUCKET).upload(path, newPhoto, { contentType: newPhoto.type });
    if (upload.error) {
      notice = "?notice=photo-failed";
    } else {
      await supabase.from("assets").update({ photo_path: path }).eq("id", assetId);
      // A small preview for the lists (lib/photo-thumbs.ts). If it fails, the
      // lists simply use the full photo, so saving still counts as done.
      try {
        const thumb = await makeThumbnail(newPhoto);
        await supabase.storage.from(ASSET_FILES_BUCKET)
          .upload(thumbPathOf(path), thumb, { contentType: "image/webp" });
      } catch (error) {
        console.error("Could not make the photo preview:", error);
      }
    }
  }
  // Remove the old file (and its preview) when the photo was replaced or removed.
  if (oldPhotoPath && ((newPhoto && notice !== "?notice=photo-failed") || d.removePhoto)) {
    await supabase.storage.from(ASSET_FILES_BUCKET).remove([oldPhotoPath, thumbPathOf(oldPhotoPath)]);
  }

  // --- 7. done ---------------------------------------------------------------
  revalidatePath("/assets", "layout");
  // A brand-new asset that saved without problems: the page offers to print its label.
  if (!d.id && !notice) notice = "?notice=created";
  redirect(`/assets/${assetId}${notice}`);
}

/** Delete an asset record (Administrator, for mistakes) and its photo. */
export async function deleteAsset(id: string): Promise<{ error?: string }> {
  const { role } = await requireOrg();
  if (!can(role, "deleteAssets")) return { error: "Only Administrators can delete assets." };
  if (!z.uuid().safeParse(id).success) return { error: "Invalid id." };

  const supabase = await createClient();
  // Photos of its maintenance jobs: the rows go with the asset, the files must be removed too.
  const { data: jobPhotos } = await supabase.from("maintenance_photos")
    .select("path, job:maintenance_records!inner(asset_id)").eq("job.asset_id", id);
  const { data, error } = await supabase.from("assets").delete().eq("id", id).select("photo_path");
  if (error) return { error: friendlyDbError(error, { foreignKey: "This asset still has history records." }) };
  // RLS silently skips rows you may not delete, so 0 rows = not allowed / not found.
  if (!data?.length) return { error: "Not found, or you don't have permission." };

  const photoPath = data[0].photo_path;
  const files = [
    ...(photoPath ? [photoPath, thumbPathOf(photoPath)] : []),
    ...(jobPhotos ?? []).map((p) => p.path),
  ];
  if (files.length) await supabase.storage.from(ASSET_FILES_BUCKET).remove(files);

  revalidatePath("/assets", "layout");
  redirect("/assets");
}

/**
 * Relocate: give an asset to someone, move it to another person or place, or
 * return it to the store. Everything happens in the database function
 * relocate_asset() (one transaction: history row + asset update).
 */
export async function relocateAsset(_prev: FormState, formData: FormData): Promise<FormState> {
  const { role } = await requireOrg();
  const values = formValues(formData);
  if (!can(role, "manageAssets")) return { error: NO_PERMISSION, values };
  const parsed = relocateSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("relocate_asset", {
    p_asset_id: d.assetId,
    // null = nobody / no location (the generated types don't know these may be null)
    p_to_employee_id: d.toHolder.employeeId as string,
    p_to_department_id: d.toHolder.departmentId ?? undefined, // a department instead of a person
    p_to_location_id: d.toLocationId as string,
    p_moved_at: d.movedAt,
    p_reason: d.reason ?? undefined,
  });
  if (error) return { error: friendlyDbError(error), values };

  revalidatePath("/assets", "layout");
  return { success: "Relocation saved." };
}
