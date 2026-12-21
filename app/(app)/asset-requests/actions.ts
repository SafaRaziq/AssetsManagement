"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { friendlyDbError } from "@/lib/db-errors";
import { RETURN_REASONS } from "@/lib/asset-returns";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

/**
 * Server Actions for asset requests. Each one calls ONE database function,
 * which checks the permission and the current status (see the 20261217100100
 * migration). The checks here only give friendlier messages earlier.
 *
 *   requestAsset        -> request_asset()          anyone in the company
 *   reviewAssetRequest  -> review_asset_request()   Administrator / ICT Officer, not their own
 *   cancelAssetRequest  -> cancel_asset_request()   the requester, or Administrator / ICT Officer
 */

const requestSchema = z.object({
  assetId: z.uuid("Choose an asset"),
  reason: z.string().trim().min(1, "Say why you need this asset").max(500, "Maximum 500 characters"),
});

/** "Request this asset": the form in the pop-up. */
export async function requestAsset(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireOrg();
  const values = formValues(formData);
  const parsed = requestSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const supabase = await createClient();
  const { data: requestId, error } = await supabase.rpc("request_asset", {
    p_asset_id: parsed.data.assetId,
    p_reason: parsed.data.reason,
  });
  if (error) return { error: friendlyDbError(error), values };

  revalidatePath("/asset-requests");
  revalidatePath(`/assets/${parsed.data.assetId}`);
  // The id lets the pop-up offer the undertaking form straight away.
  return {
    success: "Request sent. Now print the undertaking form, sign it and hand it to the ICT Officer or an Administrator.",
    createdId: requestId ?? undefined,
  };
}

/** Approve or reject. A rejection needs a reason (the requester sees it). */
export async function reviewAssetRequest(
  requestId: string,
  approve: boolean,
  notes?: string,
): Promise<{ error?: string }> {
  const { role } = await requireOrg();
  if (!can(role, "reviewAssetRequests")) return { error: "Only Administrators and ICT Officers can decide." };
  if (!z.uuid().safeParse(requestId).success) return { error: "Invalid request." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_asset_request", {
    p_request_id: requestId,
    p_approve: approve,
    p_notes: notes ?? undefined,
  });
  if (error) return { error: friendlyDbError(error) };

  // The asset changed holder (approve) and the bell / sidebar numbers changed.
  revalidatePath("/", "layout");
  return {};
}

/** Cancel a waiting request. */
export async function cancelAssetRequest(requestId: string): Promise<{ error?: string }> {
  await requireOrg();
  if (!z.uuid().safeParse(requestId).success) return { error: "Invalid request." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_asset_request", { p_request_id: requestId });
  if (error) return { error: friendlyDbError(error) };

  revalidatePath("/", "layout");
  return {};
}

// ---------------------------------------------------------------------------
// Asset returns (2026-12-23): the holder sends an asset back to HQ.
//   requestAssetReturn  -> request_asset_return()  the person who holds the asset
//   reviewAssetReturn   -> review_asset_return()   Administrator / ICT Officer, not their own
//   cancelAssetReturn   -> cancel_asset_return()   the person, or Administrator / ICT Officer
// ---------------------------------------------------------------------------

const returnSchema = z.object({
  assetId: z.uuid("Choose an asset"),
  reason: z.enum(RETURN_REASONS, "Choose why you are returning the asset"),
  details: z.string().trim().max(500, "Maximum 500 characters"),
}).refine((v) => v.reason !== "other" || v.details !== "", {
  path: ["details"], message: "Say in a few words why you are returning the asset",
});

/** "Return this asset": the form in the pop-up. */
export async function requestAssetReturn(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireOrg();
  const values = formValues(formData);
  const parsed = returnSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_asset_return", {
    p_asset_id: parsed.data.assetId,
    p_reason: parsed.data.reason,
    p_details: parsed.data.details || undefined,
  });
  if (error) return { error: friendlyDbError(error), values };

  revalidatePath("/", "layout"); // the page lists and the sidebar badge change
  return { success: "Return sent. Bring the asset to the ICT team at HQ; they confirm when they have it." };
}

/** The asset is back (receive, with the room it goes to) or the return is refused (reason required). */
export async function reviewAssetReturn(
  returnId: string,
  receive: boolean,
  locationId?: string,
  notes?: string,
): Promise<{ error?: string }> {
  const { role } = await requireOrg();
  if (!can(role, "reviewAssetRequests")) return { error: "Only Administrators and ICT Officers can decide." };
  if (!z.uuid().safeParse(returnId).success) return { error: "Invalid request." };
  if (receive && !z.uuid().safeParse(locationId).success) return { error: "Choose where the asset is kept now." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_asset_return", {
    p_return_id: returnId,
    p_receive: receive,
    p_location_id: locationId,
    p_notes: notes ?? undefined,
  });
  if (error) return { error: friendlyDbError(error) };

  revalidatePath("/", "layout");
  return {};
}

/** Cancel a waiting return. */
export async function cancelAssetReturn(returnId: string): Promise<{ error?: string }> {
  await requireOrg();
  if (!z.uuid().safeParse(returnId).success) return { error: "Invalid request." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_asset_return", { p_return_id: returnId });
  if (error) return { error: friendlyDbError(error) };

  revalidatePath("/", "layout");
  return {};
}
