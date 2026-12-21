"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { friendlyDbError } from "@/lib/db-errors";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { ASSET_FILES_BUCKET, PHOTO_MAX_BYTES, PHOTO_TYPES } from "@/lib/assets";
import { PHOTO_STAGES, todayIso, type PhotoStage } from "@/lib/maintenance";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { maintenanceSchema } from "@/lib/validations/maintenance";

/**
 * Server Actions for maintenance records (Phase 5).
 *
 * saveMaintenance (create + edit):
 *   1. permission check (friendly message; RLS is the real guard)
 *   2. validate the form (Zod)
 *   3. insert or update the row. The database then sets the asset to
 *      "Under maintenance" while the job is In progress, and back when it ends
 *      (trigger sync_asset_maintenance_status).
 *   4. open the job's page, where photos of the work can be added
 */

const NO_PERMISSION = "Only Administrators and ICT Officers can record maintenance.";

export async function saveMaintenance(_prev: FormState, formData: FormData): Promise<FormState> {
  const { organization, role } = await requireOrg();
  const values = formValues(formData);
  if (!can(role, "manageAssets")) return { error: NO_PERMISSION, values };

  const parsed = maintenanceSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);
  const d = parsed.data;

  const row = {
    type: d.type,
    status: d.status,
    title: d.title,
    description: d.description,
    vendor: d.vendor,
    cost: d.cost,
    scheduled_date: d.scheduledDate,
    // A job that is running must have a start day: today if none was given.
    started_on: d.startedOn ?? (d.status === "in_progress" ? todayIso() : null),
    completed_on: d.completedOn,
    next_due_date: d.nextDueDate,
  };

  const supabase = await createClient();
  const { data: saved, error } = d.id
    // asset_id is not updated: a record never moves to another asset.
    ? await supabase.from("maintenance_records").update(row).eq("id", d.id).select("id, asset_id").maybeSingle()
    : await supabase.from("maintenance_records")
      .insert({ ...row, organization_id: organization.id, asset_id: d.assetId })
      .select("id, asset_id").single();

  if (error) {
    return {
      error: friendlyDbError(error, {
        foreignKey: "The asset was not found.",
        check: "Some dates are missing or in the wrong order.",
      }),
      values,
    };
  }
  if (!saved) return { error: NO_PERMISSION, values };

  revalidatePath("/maintenance");
  revalidatePath("/assets", "layout");
  // Open the job's page: the natural next step is adding photos of the work.
  // "back" (where the form was opened from) is passed on for its Back link.
  redirect(`/maintenance/${saved.id}?saved=1${values.back === "list" ? "&back=list" : ""}`);
}

/** Delete a record entered by mistake (Administrator). Real jobs are Cancelled instead. */
export async function deleteMaintenance(id: string): Promise<{ error?: string }> {
  const { role } = await requireOrg();
  if (!can(role, "deleteAssets")) return { error: "Only Administrators can delete maintenance records." };
  if (!z.uuid().safeParse(id).success) return { error: "Invalid id." };

  const supabase = await createClient();
  // Remember the photo files first: the rows go with the job (on delete cascade).
  const { data: photos } = await supabase.from("maintenance_photos").select("path").eq("maintenance_id", id);
  const { data, error } = await supabase.from("maintenance_records").delete().eq("id", id).select("asset_id");
  if (error) return { error: friendlyDbError(error) };
  // RLS silently skips rows you may not delete, so 0 rows = not allowed / not found.
  if (!data?.length) return { error: "Not found, or you don't have permission." };
  if (photos?.length) await supabase.storage.from(ASSET_FILES_BUCKET).remove(photos.map((p) => p.path));

  revalidatePath("/maintenance");
  revalidatePath("/assets", "layout");
  return {};
}

// ---------------------------------------------------------------------------
// Photos of the work (before / during / after). The browser makes each photo
// smaller first and sends them ONE BY ONE, so every request stays small.
// ---------------------------------------------------------------------------

const NO_PHOTO_PERMISSION = "Only Administrators and ICT Officers can add maintenance photos.";

/**
 * Add one photo to a job:
 *   1. permission check + validate (job id, stage, image file)
 *   2. find the job (RLS: only jobs you may see) to know its asset
 *   3. upload the file to <org>/<asset>/maintenance/<job>/<stage>-<time>.jpg
 *   4. save the row; if that fails, remove the file again (no orphan files)
 */
export async function addMaintenancePhoto(formData: FormData): Promise<{ error?: string }> {
  const { organization, role } = await requireOrg();
  if (!can(role, "manageAssets")) return { error: NO_PHOTO_PERMISSION };

  const jobId = String(formData.get("jobId") ?? "");
  const stage = String(formData.get("stage") ?? "") as PhotoStage;
  const file = formData.get("photo");
  if (!z.uuid().safeParse(jobId).success || !PHOTO_STAGES.includes(stage)) return { error: "Invalid request." };
  if (!(file instanceof File) || file.size === 0) return { error: "No photo was received." };
  if (!PHOTO_TYPES.includes(file.type)) return { error: "The photo must be a JPG, PNG or WebP image." };
  if (file.size > PHOTO_MAX_BYTES) return { error: "The photo must be 4 MB or smaller." };

  const supabase = await createClient();
  const { data: job } = await supabase.from("maintenance_records")
    .select("id, asset_id").eq("organization_id", organization.id).eq("id", jobId).maybeSingle();
  if (!job) return { error: "Maintenance job not found." };

  const ext = file.type.split("/")[1].replace("jpeg", "jpg");
  // The random part keeps names unique when several photos arrive in the same millisecond.
  const path = `${organization.id}/${job.asset_id}/maintenance/${job.id}/${stage}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const upload = await supabase.storage.from(ASSET_FILES_BUCKET).upload(path, file, { contentType: file.type });
  if (upload.error) return { error: "The photo could not be uploaded. Please try again." };

  const { error } = await supabase.from("maintenance_photos")
    .insert({ organization_id: organization.id, maintenance_id: job.id, stage, path });
  if (error) {
    await supabase.storage.from(ASSET_FILES_BUCKET).remove([path]);
    return { error: friendlyDbError(error, { check: "This stage already has the maximum of 10 photos." }) };
  }

  revalidatePath(`/maintenance/${job.id}`);
  return {};
}

/** Move a photo to another stage (e.g. it was added under "Before" by mistake). */
export async function moveMaintenancePhoto(photoId: string, stage: PhotoStage): Promise<{ error?: string }> {
  const { role } = await requireOrg();
  if (!can(role, "manageAssets")) return { error: NO_PHOTO_PERMISSION };
  if (!z.uuid().safeParse(photoId).success || !PHOTO_STAGES.includes(stage)) return { error: "Invalid request." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("maintenance_photos")
    .update({ stage }).eq("id", photoId).select("maintenance_id");
  if (error) return { error: friendlyDbError(error, { check: "That stage already has the maximum of 10 photos." }) };
  if (!data?.length) return { error: "Not found, or you don't have permission." };
  revalidatePath(`/maintenance/${data[0].maintenance_id}`);
  return {};
}

/**
 * Delete a photo. The database decides: ICT Officers only while the job is open;
 * photos of a Completed / Cancelled job are evidence and only an Administrator
 * may delete them.
 */
export async function deleteMaintenancePhoto(photoId: string): Promise<{ error?: string }> {
  const { role } = await requireOrg();
  if (!can(role, "manageAssets")) return { error: NO_PHOTO_PERMISSION };
  if (!z.uuid().safeParse(photoId).success) return { error: "Invalid request." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("maintenance_photos")
    .delete().eq("id", photoId).select("path, maintenance_id");
  if (error) return { error: friendlyDbError(error) };
  if (!data?.length) {
    return { error: "This photo is locked: the job is finished, so only an Administrator can delete it." };
  }
  await supabase.storage.from(ASSET_FILES_BUCKET).remove([data[0].path]);
  revalidatePath(`/maintenance/${data[0].maintenance_id}`);
  return {};
}
