"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { deleteBrand, deleteCategory, quickAddBrand } from "@/app/(app)/master-data/actions";
import { SECTIONS } from "@/lib/assets";
import { friendlyDbError } from "@/lib/db-errors";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

/**
 * Server Actions for the folder menu in the asset sections
 * (right-click a folder, or its "⋯" button; components/assets/folder-menu.tsx).
 *
 *   Section page  (folders = categories): New folder, Rename, Delete (only when empty)
 *   Category page (folders = brands):     New folder (= new brand), Rename,
 *                                         Delete (= move its assets to another brand first)
 *   "No brand":   Rename / Delete = give those assets a brand (move_brand_folder()).
 *
 * Only Administrators and ICT Officers (manageMasterData). RLS and the
 * database function check it again.
 */

type Result = { error?: string };
const NO_PERMISSION = "Only Administrators and ICT Officers can change folders.";
const folderName = z.string().trim().min(1, "Type a name").max(100, "Maximum 100 characters");

async function start() {
  const { organization, role } = await requireOrg();
  return { organizationId: organization.id, allowed: can(role, "manageMasterData") };
}

/** Folders, Master data and asset pages all show these names: refresh them all. */
function refresh() {
  revalidatePath("/assets", "layout");
  revalidatePath("/master-data", "layout");
}

/** New folder on a section page = a new category in that section. */
export async function newCategoryFolder(section: string, rawName: string): Promise<Result> {
  const { organizationId, allowed } = await start();
  if (!allowed) return { error: NO_PERMISSION };
  const name = folderName.safeParse(rawName);
  if (!name.success) return { error: name.error.issues[0].message };
  const sectionInfo = SECTIONS.find((s) => s.value === section);
  if (!sectionInfo) return { error: "Unknown section." };

  const supabase = await createClient();
  const { error } = await supabase.from("asset_categories")
    .insert({ organization_id: organizationId, name: name.data, section: sectionInfo.value });
  if (error) return { error: friendlyDbError(error, { unique: "A category with this name already exists." }) };
  refresh();
  return {};
}

/** Rename a category folder. */
export async function renameCategoryFolder(categoryId: string, rawName: string): Promise<Result> {
  const { allowed } = await start();
  if (!allowed) return { error: NO_PERMISSION };
  const name = folderName.safeParse(rawName);
  if (!name.success) return { error: name.error.issues[0].message };
  if (!z.uuid().safeParse(categoryId).success) return { error: "Invalid folder." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("asset_categories").update({ name: name.data }).eq("id", categoryId).select("id");
  if (error) return { error: friendlyDbError(error, { unique: "A category with this name already exists." }) };
  if (!data?.length) return { error: NO_PERMISSION };
  refresh();
  return {};
}

/** Delete a category folder: only when no asset uses it (the database refuses otherwise). */
export async function deleteCategoryFolder(categoryId: string): Promise<Result> {
  const result = await deleteCategory(categoryId);
  if (!result.error) refresh();
  return result;
}

/** New folder on a category page = a new brand for this section (an existing name is reused). */
export async function newBrandFolder(section: string, rawName: string): Promise<Result> {
  const result = await quickAddBrand(rawName, section);
  if (result.error) return { error: result.error };
  refresh();
  return {};
}

/** Rename a brand folder = rename the brand (everywhere it is used). */
export async function renameBrandFolder(brandId: string, rawName: string): Promise<Result> {
  const { allowed } = await start();
  if (!allowed) return { error: NO_PERMISSION };
  const name = folderName.safeParse(rawName);
  if (!name.success) return { error: name.error.issues[0].message };
  if (!z.uuid().safeParse(brandId).success) return { error: "Invalid folder." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("brands").update({ name: name.data }).eq("id", brandId).select("id");
  if (error) return { error: friendlyDbError(error, { unique: "A brand with this name already exists. Use Delete to move the assets into it." }) };
  if (!data?.length) return { error: NO_PERMISSION };
  refresh();
  return {};
}

/**
 * Move every asset of one category from a brand (null = "No brand") to another
 * brand, typed or picked (created when new). Used by "Delete" on a brand folder
 * and by "Rename" / "Delete" on No brand. All in move_brand_folder() (database).
 */
export async function moveBrandFolder(categoryId: string, fromBrandId: string | null, rawName: string): Promise<Result> {
  const { allowed } = await start();
  if (!allowed) return { error: NO_PERMISSION };
  const name = folderName.safeParse(rawName);
  if (!name.success) return { error: name.error.issues[0].message };
  if (!z.uuid().safeParse(categoryId).success || (fromBrandId && !z.uuid().safeParse(fromBrandId).success)) {
    return { error: "Invalid folder." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("move_brand_folder", {
    p_category_id: categoryId,
    p_from_brand_id: fromBrandId as string, // null = No brand (the generated type says string)
    p_to_brand_name: name.data,
  });
  if (error) return { error: error.message };
  refresh();
  return {};
}

/** Delete an EMPTY brand folder (a brand no asset uses) = delete the brand. */
export async function deleteEmptyBrandFolder(brandId: string): Promise<Result> {
  const result = await deleteBrand(brandId);
  if (!result.error) refresh();
  return result;
}
