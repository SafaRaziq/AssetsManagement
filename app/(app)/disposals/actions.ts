"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { friendlyDbError } from "@/lib/db-errors";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { disposalCompleteSchema, disposalRequestSchema, disposalReviewSchema } from "@/lib/validations/disposal";
import { isUuid } from "@/lib/utils";

/**
 * Server Actions for the disposal workflow (Phase 6).
 *
 * Each action is thin: check the role (for a friendly message), validate the
 * form with Zod, then call ONE database function that does the real work and
 * the real permission check:
 *
 *   requestDisposal   -> request_disposal()   step 1 (Administrator/ICT Officer)
 *   reviewDisposal    -> review_disposal()    step 2 (Administrator, not the requester)
 *   completeDisposal  -> complete_disposal()  step 3 (asset becomes Disposed)
 *   cancelDisposal    -> cancel_disposal()    requester or Administrator
 */

/** Pages that show disposals or asset statuses: refresh them after every change. */
function refresh() {
  revalidatePath("/disposals", "layout");
  revalidatePath("/assets", "layout");
  revalidatePath("/maintenance");
  revalidatePath("/dashboard");
  // The sidebar badge (requests waiting for approval) is in the app layout.
  revalidatePath("/", "layout");
}

export async function requestDisposal(_prev: FormState, formData: FormData): Promise<FormState> {
  const { role } = await requireOrg();
  const values = formValues(formData);
  if (!can(role, "manageAssets")) {
    return { error: "Only Administrators and ICT Officers can request a disposal.", values };
  }

  const parsed = disposalRequestSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);
  const d = parsed.data;

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("request_disposal", {
    p_asset_id: d.assetId,
    p_method: d.method,
    p_reason: d.reason,
    // NULL is allowed (no estimate); the generated type says number only.
    p_estimated_value: d.estimatedValue as number,
  });
  if (error) return { error: friendlyDbError(error), values };

  refresh();
  redirect(`/disposals/${id}?notice=requested`);
}

export async function reviewDisposal(_prev: FormState, formData: FormData): Promise<FormState> {
  const { role } = await requireOrg();
  const values = formValues(formData);
  if (!can(role, "approveDisposals")) return { error: "Only Administrators can approve or reject.", values };

  const parsed = disposalReviewSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_disposal", {
    p_request_id: d.requestId,
    p_approve: d.decision === "approve",
    p_notes: d.notes as string, // may be NULL (see above)
  });
  if (error) return { error: friendlyDbError(error), values };

  refresh();
  redirect(`/disposals/${d.requestId}?notice=${d.decision === "approve" ? "approved" : "rejected"}`);
}

export async function completeDisposal(_prev: FormState, formData: FormData): Promise<FormState> {
  const { role } = await requireOrg();
  const values = formValues(formData);
  if (!can(role, "manageAssets")) {
    return { error: "Only Administrators and ICT Officers can complete a disposal.", values };
  }

  const parsed = disposalCompleteSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_disposal", {
    p_request_id: d.requestId,
    p_disposed_on: d.disposedOn,
    p_disposal_value: d.disposalValue as number, // may be NULL
    p_notes: d.notes as string,                  // may be NULL
  });
  if (error) return { error: friendlyDbError(error), values };

  refresh();
  redirect(`/disposals/${d.requestId}?notice=completed`);
}

export async function cancelDisposal(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireOrg();
  const requestId = formData.get("requestId");
  if (!isUuid(requestId)) return { error: "Invalid request." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_disposal", { p_request_id: requestId });
  if (error) return { error: friendlyDbError(error) };

  refresh();
  redirect(`/disposals/${requestId}?notice=cancelled`);
}
