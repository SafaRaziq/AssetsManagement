"use server";

import { revalidatePath } from "next/cache";
import {
  MAX_IMPORT_BYTES, checkRows, loadLookups, readImportFile, type CheckedRow, type ImportMessage,
} from "@/lib/asset-import";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

/** What both steps send back to the page. */
export type ImportResult = {
  /** Translated on the page (t(text, vars)). */
  error?: ImportMessage;
  /** Step "Check file": every row with its problems. */
  checked?: CheckedRow[];
  /** Step "Import": the new assets (tag + id) and anything that went wrong afterwards. */
  created?: { id: string; asset_tag: string; name: string }[];
  notices?: ImportMessage[];
};

/** Reads and checks the uploaded file (shared by both steps). */
async function readAndCheck(formData: FormData) {
  const { organization, role } = await requireOrg();
  if (!can(role, "manageAssets")) return { error: { text: "Only Administrators and ICT Officers can import assets." } } as const;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: { text: "Choose a file first." } } as const;
  if (!/\.(xlsx|csv)$/i.test(file.name)) return { error: { text: "Use an Excel (.xlsx) or CSV (.csv) file." } } as const;
  if (file.size > MAX_IMPORT_BYTES) return { error: { text: "The file is bigger than 2 MB. Split it into smaller files." } } as const;

  let data;
  try {
    data = await readImportFile(file);
  } catch {
    return { error: { text: "This file could not be read. Save it again as .xlsx or .csv and try once more." } } as const;
  }
  const supabase = await createClient();
  const lookups = await loadLookups(supabase, organization.id);
  const result = checkRows(data, lookups, organization.id);
  if (result.fileError) return { error: result.fileError } as const;
  return { supabase, result } as const;
}

/** Step 2 "Check file": nothing is saved. */
export async function checkImport(formData: FormData): Promise<ImportResult> {
  const read = await readAndCheck(formData);
  if ("error" in read) return { error: read.error };
  return { checked: read.result.checked };
}

/**
 * Step 3 "Import": checked again here (the browser could have changed anything),
 * then ALL good rows go in with ONE insert, so either all of them are saved or
 * none (e.g. if the database refuses one). Rows with a holder are then handed
 * out with relocate_asset(), like Relocate, so the history shows it.
 */
export async function runImport(formData: FormData): Promise<ImportResult> {
  const read = await readAndCheck(formData);
  if ("error" in read) return { error: read.error };
  const { supabase, result } = read;
  if (result.checked.some((r) => r.errors.length > 0)) {
    return { error: { text: "Some rows still have problems. Fix them in the file and check it again." }, checked: result.checked };
  }

  // One insert for all rows; the database gives the asset tags in this order.
  const { data: created, error } = await supabase
    .from("assets")
    .insert(result.ready.map((r) => r.insert))
    .select("id, asset_tag, name");
  if (error || !created) {
    return { error: { text: "Nothing was imported: {reason}.", vars: { reason: error?.message ?? "the database refused the rows" } } };
  }

  // Hand out the held ones (same order as the insert).
  const notices: ImportMessage[] = [];
  for (const [i, row] of result.ready.entries()) {
    if (!row.holder) continue;
    const { error: moveError } = await supabase.rpc("relocate_asset", {
      p_asset_id: created[i].id,
      p_to_employee_id: row.holder.employeeId as string,          // null when a department gets it
      p_to_department_id: row.holder.departmentId ?? undefined,    // the whole department (shared asset)
      p_to_location_id: (row.insert.location_id ?? null) as string, // null = no location (generated type is too strict)
      p_reason: "Imported from a file",
    });
    if (moveError) {
      notices.push({ text: "{tag} (line {line}): saved, but not handed out ({reason}). Use Relocate.",
        vars: { tag: created[i].asset_tag, line: row.line, reason: moveError.message } });
    }
  }

  revalidatePath("/assets", "layout");
  revalidatePath("/dashboard");
  return { created, notices };
}
