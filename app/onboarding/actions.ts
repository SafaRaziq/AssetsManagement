"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { setCurrentOrgCookie } from "@/lib/org";
import { organizationSchema } from "@/lib/validations/organization";

export async function createOrganization(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const values = formValues(formData);
  const parsed = organizationSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const supabase = await createClient();
  // One database function creates the organization AND makes us its Owner.
  const { data: orgId, error } = await supabase.rpc("create_organization", {
    p_name: parsed.data.name,
    p_currency: parsed.data.currency,
    p_asset_tag_prefix: parsed.data.assetTagPrefix,
  });
  if (error || !orgId) return { error: error?.message ?? "Could not create organization", values };

  await setCurrentOrgCookie(orgId);
  revalidatePath("/", "layout");
  redirect("/dashboard");
}
