"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { friendlyDbError } from "@/lib/db-errors";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { todayIso } from "@/lib/maintenance";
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
 *   4. go back to the asset's page (or the Maintenance list)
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
    ? await supabase.from("maintenance_records").update(row).eq("id", d.id).select("asset_id").maybeSingle()
    : await supabase.from("maintenance_records")
      .insert({ ...row, organization_id: organization.id, asset_id: d.assetId })
      .select("asset_id").single();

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
  // "back" tells us where the form was opened from.
  redirect(values.back === "list" ? "/maintenance" : `/assets/${saved.asset_id}`);
}

/** Delete a record entered by mistake (Administrator). Real jobs are Cancelled instead. */
export async function deleteMaintenance(id: string): Promise<{ error?: string }> {
  const { role } = await requireOrg();
  if (!can(role, "deleteAssets")) return { error: "Only Administrators can delete maintenance records." };
  if (!z.uuid().safeParse(id).success) return { error: "Invalid id." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("maintenance_records").delete().eq("id", id).select("asset_id");
  if (error) return { error: friendlyDbError(error) };
  // RLS silently skips rows you may not delete, so 0 rows = not allowed / not found.
  if (!data?.length) return { error: "Not found, or you don't have permission." };

  revalidatePath("/maintenance");
  revalidatePath("/assets", "layout");
  return {};
}
