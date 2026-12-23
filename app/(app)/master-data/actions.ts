"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { BRAND_LOGOS_BUCKET, checkLogo } from "@/lib/brands";
import { friendlyDbError } from "@/lib/db-errors";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import {
  brandSchema, categorySchema, customFieldSchema, departmentSchema, employeeSchema, locationSchema, modelSchema,
  toFieldKey,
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
const NO_PERMISSION = "Only Administrators and ICT Officers can change master data.";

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
    "This department is still used by assets or employees. Mark it inactive instead.");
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
    "This location still contains other locations, or is used by assets, employees or relocation history. Mark it inactive instead.");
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

  const { id, name, section, code, description, usefulLifeMonths, minAvailable, isActive } = parsed.data;
  const row = {
    name, section, code, description, useful_life_months: usefulLifeMonths,
    min_available: minAvailable, // dashboard low stock alert (null = none)
    is_active: isActive,
  };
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
/* Brands and models                                                   */
/* ------------------------------------------------------------------ */

export async function saveBrand(_prev: FormState, formData: FormData): Promise<FormState> {
  const { organizationId, allowed } = await start();
  // Several checkboxes share the name "sections": getAll() returns every ticked one.
  const sections = formData.getAll("sections").map(String);
  // Echoed back as "it,vehicle" so the dialog can re-tick them after an error.
  // (formValues() skips files, so the logo is never echoed.)
  const values = { ...formValues(formData), sections: sections.join(",") };
  if (!allowed) return { error: NO_PERMISSION, values };
  const parsed = brandSchema.safeParse({ ...values, sections });

  // The optional logo (a file input called "logo"); an empty input sends a 0-byte file.
  const logo = formData.get("logo");
  const newLogo = logo instanceof File && logo.size > 0 ? logo : null;
  const logoError = newLogo ? checkLogo(newLogo) : null;
  if (!parsed.success || logoError) {
    const state: FormState = parsed.success
      ? { error: "Please fix the highlighted fields.", values }
      : zodErrorState(parsed.error, values);
    return { ...state, fieldErrors: { ...state?.fieldErrors, ...(logoError ? { logo: [logoError] } : {}) } };
  }

  const { id, name, isActive, removeLogo } = parsed.data;
  const row = { name, sections: parsed.data.sections, is_active: isActive };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("brands").update(row).eq("id", id).select("id, logo_path")
    : await supabase.from("brands").insert({ ...row, organization_id: organizationId }).select("id, logo_path");

  if (error) return { error: friendlyDbError(error, { unique: "This brand already exists." }), values };
  if (!data?.length) return { error: NO_PERMISSION, values };

  // Logo: upload the new one (folder = company / brand), or remove it; then delete the old file.
  const brandId = data[0].id;
  const oldPath = data[0].logo_path;
  let logoFailed = false;
  if (newLogo) {
    const ext = newLogo.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${organizationId}/${brandId}/logo-${Date.now()}.${ext}`;
    const upload = await supabase.storage.from(BRAND_LOGOS_BUCKET).upload(path, newLogo, { contentType: newLogo.type });
    logoFailed = Boolean(upload.error);
    if (!logoFailed) await supabase.from("brands").update({ logo_path: path }).eq("id", brandId);
  } else if (removeLogo && oldPath) {
    await supabase.from("brands").update({ logo_path: null }).eq("id", brandId);
  }
  if (oldPath && ((newLogo && !logoFailed) || (!newLogo && removeLogo))) {
    await supabase.storage.from(BRAND_LOGOS_BUCKET).remove([oldPath]);
  }

  revalidatePath("/master-data/brands");
  if (logoFailed) return { error: "The brand was saved, but the logo could not be uploaded. Try again.", values };
  return { success: id ? "Brand updated." : "Brand added." };
}

export async function deleteBrand(id: string): Promise<ActionResult> {
  // Remember the logo first: after the delete the row (and its path) is gone.
  const supabase = await createClient();
  const { data: brand } = await supabase.from("brands").select("logo_path").eq("id", id).maybeSingle();
  const result = await deleteRow("brands", id, "/master-data/brands",
    "Assets still use this brand or its models. Mark it inactive instead.");
  if (!result.error && brand?.logo_path) {
    await supabase.storage.from(BRAND_LOGOS_BUCKET).remove([brand.logo_path]);
  }
  return result;
}

export async function saveModel(_prev: FormState, formData: FormData): Promise<FormState> {
  const { organizationId, allowed } = await start();
  const values = formValues(formData);
  if (!allowed) return { error: NO_PERMISSION, values };
  const parsed = modelSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const { id, brandId, name, isActive } = parsed.data;
  const supabase = await createClient();
  // The brand of a model is fixed after creation (assets point to brand + model).
  const { data, error } = id
    ? await supabase.from("models").update({ name, is_active: isActive }).eq("id", id).select("id")
    : await supabase.from("models")
      .insert({ organization_id: organizationId, brand_id: brandId, name, is_active: isActive }).select("id");

  if (error) {
    return {
      error: friendlyDbError(error, {
        unique: "This brand already has a model with this name.",
        foreignKey: "This brand does not exist.",
      }),
      values,
    };
  }
  if (!data?.length) return { error: NO_PERMISSION, values };

  revalidatePath("/master-data/brands");
  return { success: id ? "Model updated." : "Model added." };
}

export async function deleteModel(id: string): Promise<ActionResult> {
  return deleteRow("models", id, "/master-data/brands", "Assets still use this model. Mark it inactive instead.");
}

/* ------------------------------------------------------------------ */
/* Employees                                                           */
/* ------------------------------------------------------------------ */

export async function saveEmployee(_prev: FormState, formData: FormData): Promise<FormState> {
  const { organizationId, allowed } = await start();
  const values = formValues(formData);
  if (!allowed) return { error: NO_PERMISSION, values };
  const parsed = employeeSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const d = parsed.data;
  const row = {
    full_name: d.fullName,
    staff_no: d.staffNo,
    email: d.email,
    phone: d.phone,
    job_title: d.jobTitle,
    department_id: d.departmentId,
    location_id: d.locationId,
    user_id: d.userId,
    is_active: d.isActive,
  };
  const supabase = await createClient();
  const { data, error } = d.id
    ? await supabase.from("employees").update(row).eq("id", d.id).select("id")
    : await supabase.from("employees").insert({ ...row, organization_id: organizationId }).select("id");

  if (error) {
    return {
      error: friendlyDbError(error, {
        unique: "This staff number is already used, or this login is already linked to another employee.",
        foreignKey: "The chosen department, location or login does not belong to this organization.",
      }),
      values,
    };
  }
  if (!data?.length) return { error: NO_PERMISSION, values };

  revalidatePath("/master-data/employees");
  return { success: d.id ? "Employee updated." : "Employee added." };
}

export async function deleteEmployee(id: string): Promise<ActionResult> {
  return deleteRow("employees", id, "/master-data/employees",
    "This employee holds assets or appears in the relocation history. Mark them inactive instead.");
}

/* ------------------------------------------------------------------ */
/* Shared delete                                                       */
/* ------------------------------------------------------------------ */

async function deleteRow(
  table: "departments" | "locations" | "asset_categories" | "custom_field_definitions" | "brands" | "models" | "employees",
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

/* ------------------------------------------------------------------ */
/* Quick add from the asset form ("+ New brand" / "+ New model")       */
/* ------------------------------------------------------------------ */

type QuickAddResult = { id?: string; name?: string; error?: string };
const quickName = z.string().trim().min(1, "Type a name").max(100, "Maximum 100 characters");

/**
 * Add a brand without leaving the asset form. It is created for the section of
 * the chosen category (e.g. IT assets); more sections can be ticked later under
 * Master data → Brands & models. If the brand already exists, it is reused and
 * the section is added to it.
 */
export async function quickAddBrand(rawName: string, section: string): Promise<QuickAddResult> {
  const { organizationId, allowed } = await start();
  if (!allowed) return { error: NO_PERMISSION };
  const parsedName = quickName.safeParse(rawName);
  const parsedSection = brandSchema.shape.sections.element.safeParse(section);
  if (!parsedName.success) return { error: parsedName.error.issues[0].message };
  if (!parsedSection.success) return { error: "Choose a category first." };

  const supabase = await createClient();
  // Same name (any upper/lower case)? Use that brand instead of failing.
  const { data: existing } = await supabase.from("brands").select("id, name, sections")
    .eq("organization_id", organizationId).ilike("name", parsedName.data.replace(/[%_\\]/g, "\\$&")).maybeSingle();
  if (existing) {
    if (!existing.sections.includes(parsedSection.data)) {
      await supabase.from("brands").update({ sections: [...existing.sections, parsedSection.data] }).eq("id", existing.id);
    }
    revalidatePath("/master-data/brands");
    return { id: existing.id, name: existing.name };
  }

  const { data, error } = await supabase.from("brands")
    .insert({ organization_id: organizationId, name: parsedName.data, sections: [parsedSection.data] })
    .select("id, name").single();
  if (error) return { error: friendlyDbError(error, { unique: "This brand already exists." }) };
  revalidatePath("/master-data/brands");
  return { id: data.id, name: data.name };
}

/** Add a model to a brand without leaving the asset form. An existing model of that brand is reused. */
export async function quickAddModel(brandId: string, rawName: string): Promise<QuickAddResult> {
  const { organizationId, allowed } = await start();
  if (!allowed) return { error: NO_PERMISSION };
  const parsedName = quickName.safeParse(rawName);
  if (!parsedName.success) return { error: parsedName.error.issues[0].message };
  if (!z.uuid().safeParse(brandId).success) return { error: "Choose a brand first." };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("models").select("id, name")
    .eq("brand_id", brandId).ilike("name", parsedName.data.replace(/[%_\\]/g, "\\$&")).maybeSingle();
  if (existing) return { id: existing.id, name: existing.name };

  // The composite foreign key (organization_id, brand_id) refuses a brand of another company.
  const { data, error } = await supabase.from("models")
    .insert({ organization_id: organizationId, brand_id: brandId, name: parsedName.data })
    .select("id, name").single();
  if (error) return { error: friendlyDbError(error, { unique: "This model already exists.", foreignKey: "Brand not found." }) };
  revalidatePath("/master-data/brands");
  return { id: data.id, name: data.name };
}
