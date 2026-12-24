"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { getCompanyInfo } from "@/lib/org";
import { createAdminClient } from "@/lib/supabase/admin";
import { forgotPasswordSchema, loginSchema, signUpSchema } from "@/lib/validations/auth";

/**
 * Server Actions for authentication.
 * revalidatePath("/", "layout") clears the browser's cached pages, because
 * after logging in/out every page looks different. They run on the server only, so the
 * browser never talks to Supabase Auth directly for these steps.
 */

/**
 * True when Supabase could not be reached at all (wrong URL in .env.local,
 * local Supabase not started, no internet). Supabase reports this as status 0.
 */
function isConnectionError(error: { status?: number; message: string }) {
  return error.status === 0 || error.message.toLowerCase().includes("fetch failed");
}

/**
 * Supabase's account errors in plain words. Unknown errors keep Supabase's own text.
 * Codes: https://supabase.com/docs/guides/auth/debugging/error-codes
 */
const SIGN_UP_ERRORS: Record<string, string> = {
  over_request_rate_limit: "Too many attempts. Please wait a few minutes and try again.",
  user_already_exists: "An account with this e-mail already exists. Log in instead.",
  email_exists: "An account with this e-mail already exists. Log in instead.",
  weak_password: "This password is too easy to guess. Use at least 8 characters with letters and numbers.",
  email_address_invalid: "This e-mail address can't be used. Check it for typos.",
  signup_disabled: "Sign-up is switched off. Ask an administrator to add you.",
};

function signUpErrorText(code: string | undefined, fallback: string): string {
  return (code && SIGN_UP_ERRORS[code]) || fallback;
}

const CONNECTION_ERROR =
  "Cannot reach the authentication server. Check the Supabase settings in .env.local.";

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (isConnectionError(error)) return { error: CONNECTION_ERROR, values: { email: values.email ?? "" } };
    return {
      error: error.code === "email_not_confirmed"
        ? "Please confirm your e-mail address first (check your inbox)."
        : "Invalid e-mail or password.",
      values: { email: values.email ?? "" },
    };
  }

  revalidatePath("/", "layout");
  redirect(safeNextPath(values.next));
}

/**
 * Create an account. NO e-mail step: the account is created already confirmed
 * (with the secret-key client, because the normal sign-up would send a
 * confirmation e-mail) and the person is logged in straight away. Then:
 * 1. Company not set up yet → this first user goes to /setup and becomes Administrator.
 * 2. Came from an invitation link (next=/invite/...) → they accept it and get its role.
 * 3. Otherwise → they join the company straight away as Staff (join_company();
 *    no approval needed). Administrators get a "New user joined" notification
 *    and can change the role later on Users & members.
 */
export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const safeValues = { fullName: values.fullName, email: values.email }; // never echo the password
  const parsed = signUpSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, safeValues);

  const next = safeNextPath(values.next);
  const supabase = await createClient();
  const company = await getCompanyInfo();
  const inviteToken = next.startsWith("/invite/") ? next.slice("/invite/".length) : "";

  // An invitation link only works for the e-mail address it was made for.
  if (company.isSetUp && inviteToken) {
    const { data: invites } = await supabase.rpc("get_invitation", { p_token: inviteToken });
    const invite = invites?.[0];
    if (!invite || invite.status !== "pending" || invite.email !== parsed.data.email.toLowerCase()) {
      return { error: "This invitation link is not valid for this e-mail address.", values: safeValues };
    }
  }

  // 1. Create the login account, already confirmed (so no e-mail is sent).
  //    The secret-key client is only used for this one account step.
  const admin = createAdminClient();
  const { error: createError } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.fullName }, // our trigger copies it to profiles
  });
  if (createError) {
    const message = isConnectionError(createError) ? CONNECTION_ERROR : signUpErrorText(createError.code, createError.message);
    return { error: message, values: safeValues };
  }

  // 2. Log them in with the normal client (sets the session cookie).
  const { error: loginError } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (loginError) return { success: "Your account was created. Please log in." };

  // 3. Self sign-up: join the company as Staff straight away (this also
  //    notifies the Administrators). If it fails, /setup explains why.
  if (company.isSetUp && !inviteToken) {
    const { error: joinError } = await supabase.rpc("join_company");
    revalidatePath("/", "layout");
    redirect(joinError ? "/setup" : "/dashboard");
  }

  revalidatePath("/", "layout");
  redirect(next);
}

export async function logout(formData?: FormData) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  const next = formData?.get("next");
  redirect(typeof next === "string" && next ? `/login?next=${encodeURIComponent(safeNextPath(next))}` : "/login");
}

/**
 * "Forgot password?" There is no e-mail in this system, so the request goes to
 * the Administrators (request_password_reset() saves it and a trigger notifies
 * them); one of them sets a new password on Users & members and tells the person.
 * The answer is ALWAYS the same, whether the e-mail has an account or not, so
 * this page cannot be used to find out who has an account.
 */
export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_password_reset", { p_email: parsed.data.email });
  if (error) {
    if (isConnectionError(error)) return { error: CONNECTION_ERROR, values };
    return { error: "Something went wrong. Please try again.", values };
  }
  return {
    success: "Request sent. If this e-mail has an account, an Administrator has been told. They will set a new password and give it to you.",
  };
}
