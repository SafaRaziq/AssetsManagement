"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { requireOrg } from "@/lib/org";
import { brandColorSchema, organizationSchema } from "@/lib/validations/organization";

export async function updateOrganization(_prev: FormState, formData: FormData): Promise<FormState> {
  const { organization } = await requireOrg();
  const values = formValues(formData);
  const parsed = organizationSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({
      name: parsed.data.name,
      currency: parsed.data.currency,
      asset_tag_prefix: parsed.data.assetTagPrefix,
    })
    .eq("id", organization.id)
    .select("id");

  if (error) return { error: error.message, values };
  // RLS silently skips rows you may not update, so 0 rows = no permission.
  if (!data?.length) return { error: "You don't have permission to change these settings.", values };

  revalidatePath("/", "layout");
  return { success: "Company settings saved." };
}

/** Colour of the fractal glass design on the landing, login and sign-up pages. */
export async function updateBrandColor(_prev: FormState, formData: FormData): Promise<FormState> {
  const { organization } = await requireOrg();
  const values = formValues(formData);
  const parsed = brandColorSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({ brand_color: parsed.data.brandColor })
    .eq("id", organization.id)
    .select("id");

  if (error) return { error: error.message, values };
  if (!data?.length) return { error: "You don't have permission to change these settings.", values };

  revalidatePath("/", "layout");
  return { success: "Colour saved. Open the login page to see it." };
}
