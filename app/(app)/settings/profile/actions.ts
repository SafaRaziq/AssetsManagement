"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";
import { changePasswordSchema, profileSchema, roleRequestSchema, selfEmployeeSchema } from "@/lib/validations/profile";

/**
 * Server Actions for "My profile". They only ever change the logged-in user's
 * own account. RLS ("profiles: update self") also guarantees that.
 */

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = formValues(formData);
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName })
    .eq("id", user.id);
  if (error) return { error: error.message, values };

  // Keep the name in the login account too (used if the profile is ever rebuilt).
  await supabase.auth.updateUser({ data: { full_name: parsed.data.fullName } });

  // The name is shown in the top bar on every page, so refresh the whole layout.
  revalidatePath("/", "layout");
  return { success: "Your name was updated.", values: { fullName: parsed.data.fullName } };
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = formValues(formData);
  const parsed = changePasswordSchema.safeParse(values);
  // Never echo passwords back to the browser.
  if (!parsed.success) return zodErrorState(parsed.error);

  const supabase = await createClient();

  // 1. Check the current password by logging in with it again. This stops
  //    someone who finds an unlocked computer from changing the password.
  const { error: checkError } = await supabase.auth.signInWithPassword({
    email: user.email!,
    password: parsed.data.currentPassword,
  });
  if (checkError) {
    return { fieldErrors: { currentPassword: ["Current password is not correct"] }, error: "Password not changed." };
  }

  // 2. Set the new password.
  const { error } = await supabase.auth.updateUser({ password: parsed.data.newPassword });
  if (error) return { error: error.message };

  return { success: "Your password was changed. Use the new password next time you log in." };
}

/**
 * Ask an Administrator for another role (e.g. Staff → ICT Officer).
 * request_role() in the database checks everything (one open request at a time,
 * no owner role, Administrators can't use it) and the Administrators get a notification.
 */
export async function requestRole(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const values = formValues(formData);
  const parsed = roleRequestSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_role", {
    p_role: parsed.data.role,
    p_reason: parsed.data.reason,
  });
  if (error) return { error: error.message, values };
  revalidatePath("/settings/profile");
  return { success: "Request sent. An Administrator will decide." };
}

/**
 * "Register my staff record": for a login that has no employee record yet.
 * register_my_employee() creates it (linked to this login) and tells the
 * Administrators and ICT Officers. It then shows under Master data → Employees.
 */
export async function registerMyEmployee(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const values = formValues(formData);
  const parsed = selfEmployeeSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_my_employee", {
    p_full_name: d.fullName,
    p_job_title: d.jobTitle,
    p_department_id: d.departmentId,
    p_location_id: d.locationId,
    p_phone: (d.phone || null) as string, // NULL = no phone (generator types it as non-null)
  });
  if (error) return { error: error.message, values };
  revalidatePath("/", "layout");
  return { success: "Your staff record is registered." };
}
