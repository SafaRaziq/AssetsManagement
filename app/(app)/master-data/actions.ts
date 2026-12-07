"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { friendlyDbError } from "@/lib/db-errors";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import {
  categorySchema, customFieldSchema, departmentSchema, locationSchema, toFieldKey,
} from "@/lib/validations/master-data";

/**
 * Server Actions for master data (Phase 2): departments, locations, asset
 * categories and their custom fields.
 *
 * Pattern used by every "save" action:
 *   1. find the current organization and check the role (for a friendly message)
 *   2. validate the form with Zod
 *   3. insert (no id) or update (with id) through the normal Supabase client,
 *      so Row Level Security in the database is the real guard
 *   4. refresh the page data with revalidatePath
 */

type ActionResult = { error?: string };
const NO_PERMISSION = "Only Owners, Admins and Asset Managers can change master data.";

/** Common start of every action: current organization + permission check. */
async function start() {
  const { organization, role } = await requireOrg();
  return { organizationId: organization.id, allowed: can(role, "manageMasterData") };
}

/* ------------------------------------------------------------------ */
/* Departments                                                         */
/* ------------------------------------------------------------------ */

export async function saveDepartment(_prev: FormState, formData: FormData): Promise<FormState> {
  const { organizationId, allowed } = await start();
  const values = formValues(formData);
  if (!allowed) return { error: NO_PERMISSION, values };
  const parsed = departmentSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const { id, name, code, headUserId, isActive } = parsed.data;
  const row = { name, code, head_user_id: headUserId, is_active: isActive };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("departments").update(row).eq("id", id).select("id")
    : await supabase.from("departments").insert({ ...row, organization_id: organizationId }).select("id");

  if (error) {
    return {
      error: friendlyDbError(error, {
        unique: "A department with this name or code already exists.",
        foreignKey: "The selected head is not a member of this organization.",
      }),
      values,
    };
  }
  if (!data?.length) return { error: NO_PERMISSION, values };

  revalidatePath("/master-data/departments");
  return { success: id ? "Department updated." : "Department added." };
}

export async function deleteDepartment(id: string): Promise<ActionResult> {
  return deleteRow("departments", id, "/master-data/departments",
    "This department is still used by assets. Mark it inactive instead.");
}

/* ------------------------------------------------------------------ */
/* Locations                                                           */
/* ------------------------------------------------------------------ */

export async function saveLocation(_prev: FormState, formData: FormData): Promise<FormState> {
  const { organizationId, allowed } = await start();
  const values = formValues(formData);
  if (!allowed) return { error: NO_PERMISSION, values };
  const parsed = locationSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const { id, name, parentId, address, isActive } = parsed.data;
  const row = { name, parent_id: parentId, address, is_active: isActive };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("locations").update(row).eq("id", id).select("id")
    : await supabase.from("locations").insert({ ...row, organization_id: organizationId }).select("id");

  if (error) {
    return {
      error: friendlyDbError(error, {
        unique: "There is already a location with this name in the same place.",
        foreignKey: "The selected parent location does not exist.",
      }),
      values,
    };
  }
  if (!data?.length) return { error: NO_PERMISSION, values };

  revalidatePath("/master-data/locations");
  return { success: id ? "Location updated." : "Location added." };
}

export async function deleteLocation(id: string): Promise<ActionResult> {
  return deleteRow("locations", id, "/master-data/locations",
    "This location still contains other locations (or assets). Delete or move those first.");
}

/* ------------------------------------------------------------------ */
/* Asset categories                                                    */
/* ------------------------------------------------------------------ */

export async function saveCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  const { organizationId, allowed } = await start();
  const values = formValues(formData);
  if (!allowed) return { error: NO_PERMISSION, values };
  const parsed = categorySchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const { id, name, code, description, usefulLifeMonths, isActive } = parsed.data;
  const row = { name, code, description, useful_life_months: usefulLifeMonths, is_active: isActive };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("asset_categories").update(row).eq("id", id).select("id")
    : await supabase.from("asset_categories").insert({ ...row, organization_id: organizationId }).select("id");

  if (error) {
    return { error: friendlyDbError(error, { unique: "A category with this name or code already exists." }), values };
  }
  if (!data?.length) return { error: NO_PERMISSION, values };

  revalidatePath("/master-data/categories", "layout"); // list + detail pages
  return { success: id ? "Category updated." : "Category added." };
}

export async function deleteCategory(id: string): Promise<ActionResult> {
  return deleteRow("asset_categories", id, "/master-data/categories",
    "This category is still used by assets. Mark it inactive instead.");
}

/* ------------------------------------------------------------------ */
/* Custom field definitions                                            */
/* ------------------------------------------------------------------ */

export async function saveCustomField(_prev: FormState, formData: FormData): Promise<FormState> {
  const { organizationId, allowed } = await start();
  const values = formValues(formData);
  if (!allowed) return { error: NO_PERMISSION, values };
  const parsed = customFieldSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const { id, categoryId, label, fieldType, options, isRequired, sortOrder, isActive } = parsed.data;
  const supabase = await createClient();
  // Choices are only stored for dropdown fields (the database checks this too).
  const optionsJson = fieldType === "select" ? options : null;

  let result;
  if (id) {
    // The key, type and category are fixed after creation: existing asset values
    // are stored under the key, so changing it would "lose" them.
    result = await supabase
      .from("custom_field_definitions")
      .update({ label, options: optionsJson, is_required: isRequired, sort_order: sortOrder, is_active: isActive })
      .eq("id", id)
      .select("id");
  } else {
    result = await supabase
      .from("custom_field_definitions")
      .insert({
        organization_id: organizationId,
        category_id: categoryId,
        field_key: toFieldKey(label),
        label,
        field_type: fieldType,
        options: optionsJson,
        is_required: isRequired,
        sort_order: sortOrder,
        is_active: isActive,
      })
      .select("id");
  }

  if (result.error) {
    return {
      error: friendlyDbError(result.error, {
        unique: "This category already has a field with the same name. Choose a different label.",
        foreignKey: "This category does not exist.",
      }),
      values,
    };
  }
  if (!result.data?.length) return { error: NO_PERMISSION, values };

  revalidatePath(`/master-data/categories/${categoryId}`);
  revalidatePath("/master-data/categories");
  return { success: id ? "Field updated." : "Field added." };
}

export async function deleteCustomField(id: string): Promise<ActionResult> {
  return deleteRow("custom_field_definitions", id, "/master-data/categories", undefined, "layout");
}

/* ------------------------------------------------------------------ */
/* Shared delete                                                       */
/* ------------------------------------------------------------------ */

async function deleteRow(
  table: "departments" | "locations" | "asset_categories" | "custom_field_definitions",
  id: string,
  path: string,
  inUseMessage?: string,
  revalidateType?: "layout",
): Promise<ActionResult> {
  const { allowed } = await start();
  if (!allowed) return { error: NO_PERMISSION };
  if (!z.uuid().safeParse(id).success) return { error: "Invalid id." };

  const supabase = await createClient();
  const { data, error } = await supabase.from(table).delete().eq("id", id).select("id");
  if (error) return { error: friendlyDbError(error, { foreignKey: inUseMessage }) };
  // RLS silently skips rows you may not delete, so 0 rows = not allowed / not found.
  if (!data?.length) return { error: "Not found, or you don't have permission." };

  revalidatePath(path, revalidateType);
  return {};
}
