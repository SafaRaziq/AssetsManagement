"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { friendlyDbError } from "@/lib/db-errors";
import { formValues, type FormState } from "@/lib/form";
import { ITEM_REQUEST_KINDS, MAX_ITEM_ROWS, type ItemRequestKind } from "@/lib/item-requests";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";

/**
 * Server Actions for replacement item / upgrade requests. Each one calls ONE
 * database function, which checks the permission and the current status (see
 * the 20261223140100 migration). The checks here only give friendlier messages.
 *
 *   submitItemRequest    -> submit_item_request()    the holder, or Admin / ICT Officer for them
 *   reviewItemRequest    -> review_item_request()    Admin / ICT Officer
 *   completeItemRequest  -> complete_item_request()  Admin / ICT Officer (section F)
 *   cancelItemRequest    -> cancel_item_request()    the applicant / sender, or Admin / ICT Officer
 */

/** Sections C-E of the form. The rows are named like "desc-0", "qty-0", "returned-0". */
export async function submitItemRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireOrg();
  const values = formValues(formData);
  const kind = String(formData.get("kind")) as ItemRequestKind;
  const assetId = String(formData.get("assetId") ?? "");
  if (!ITEM_REQUEST_KINDS.includes(kind)) return { error: "Choose replacement or upgrade.", values };
  if (!isUuid(assetId)) return { error: "Choose the asset.", fieldErrors: { assetId: ["Choose the asset"] }, values };

  // Section D: every ticked box has name="reason".
  const reasons = formData.getAll("reason").map(String);
  const reasonOther = String(formData.get("reasonOther") ?? "").trim();
  if (reasons.length === 0) return { error: "Tick at least one reason (section D).", values };

  // Section E: read the rows; empty rows are skipped by the database.
  const items = [];
  for (let i = 0; i < MAX_ITEM_ROWS; i++) {
    const text = (name: string) => String(formData.get(`${name}-${i}`) ?? "").trim();
    const qty = Number(text("qty") || "1");
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) return { error: `Row ${i + 1}: quantity must be 1 to 99.`, values };
    if (kind === "replacement") {
      if (text("desc")) items.push({ description: text("desc"), qty, old_returned: text("returned") === "yes" });
    } else if (text("component")) {
      items.push({ component: text("component"), current: text("current"), requested: text("requested"), qty });
    }
  }
  const problem = z.string().trim().min(1).max(1000).safeParse(formData.get("problem"));
  if (!problem.success) {
    const message = kind === "replacement" ? "Describe the problem (max. 1000 characters)" : "Give the reason for the upgrade (max. 1000 characters)";
    return { error: message, fieldErrors: { problem: [message] }, values };
  }

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("submit_item_request", {
    p_kind: kind,
    p_asset_id: assetId,
    p_reasons: reasons,
    p_reason_other: reasonOther,
    p_items: items,
    p_problem: problem.data,
  });
  if (error || !id) return { error: friendlyDbError(error ?? { message: "Not saved" }), values };

  revalidatePath("/", "layout"); // sidebar badge, bell, dashboard
  redirect(`/item-requests/${id}?sent=1`);
}

/** Approve or reject (a rejection needs a reason; the applicant sees it). */
export async function reviewItemRequest(requestId: string, approve: boolean, notes?: string): Promise<{ error?: string }> {
  const { role } = await requireOrg();
  if (!can(role, "reviewAssetRequests")) return { error: "Only Administrators and ICT Officers can decide." };
  if (!isUuid(requestId)) return { error: "Invalid request." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_item_request", {
    p_request_id: requestId, p_approve: approve, p_notes: notes ?? undefined,
  });
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/", "layout");
  return {};
}

const completeSchema = z.object({
  requestId: z.uuid(),
  method: z.enum(["stock", "purchase"], "Choose where the new item comes from"),
  newSerial: z.string().trim().max(100, "Maximum 100 characters"),
  completedOn: z.iso.date("Enter the date"),
  oldItem: z.enum(["disposed", "repair", "it_store", "spare"], "Choose what happened to the old item"),
  // Upgrade only: "yes" / "no"; empty for a replacement.
  compatibility: z.enum(["yes", "no", ""]).prefault(""),
  remarks: z.string().trim().max(500, "Maximum 500 characters").prefault(""),
});

/** Section F: the work is done. */
export async function completeItemRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  const { role } = await requireOrg();
  const values = formValues(formData);
  if (!can(role, "reviewAssetRequests")) return { error: "Only Administrators and ICT Officers can complete a request.", values };
  const parsed = completeSchema.safeParse(values);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form.", values };
  }
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_item_request", {
    p_request_id: d.requestId,
    p_method: d.method,
    p_new_serial: d.newSerial,
    p_completed_on: d.completedOn,
    p_old_item_action: d.oldItem,
    // NULL for a replacement (the generated type says boolean: see CLAUDE.md about nullable RPC args).
    p_compatibility: (d.compatibility === "" ? null : d.compatibility === "yes") as boolean,
    p_remarks: d.remarks,
  });
  if (error) return { error: friendlyDbError(error), values };
  revalidatePath("/", "layout");
  return { success: "Completed. Print the form for the signatures." };
}

/** Cancel a waiting (or, for Admin / ICT, an approved) request. */
export async function cancelItemRequest(requestId: string): Promise<{ error?: string }> {
  await requireOrg();
  if (!isUuid(requestId)) return { error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_item_request", { p_request_id: requestId });
  if (error) return { error: friendlyDbError(error) };
  revalidatePath("/", "layout");
  return {};
}
