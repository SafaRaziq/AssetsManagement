"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { organizationSchema } from "@/lib/validations/organization";

/**
 * First-time setup: create THE company. Works only once: the database allows a
 * single organization, so a second attempt fails with a unique violation (23505).
 */
export async function setupCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const values = formValues(formData);
  const parsed = organizationSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const supabase = await createClient();
  // One database function creates the company AND makes us its Administrator (Owner).
  const { data: orgId, error } = await supabase.rpc("create_organization", {
    p_name: parsed.data.name,
    p_currency: parsed.data.currency,
    p_asset_tag_prefix: parsed.data.assetTagPrefix,
  });
  if (error?.code === "23505") return { error: "The company is already set up. Ask an administrator to add you.", values };
  if (error || !orgId) return { error: error?.message ?? "Could not set up the company", values };

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

/**
 * "Ask for access" on /setup: for a logged-in account that is not a member
 * (e.g. someone removed earlier). request_access() checks everything and
 * notifies the Administrators.
 */
export async function askForAccess() {
  await requireUser();
  const supabase = await createClient();
  await supabase.rpc("request_access");
  revalidatePath("/setup");
}
