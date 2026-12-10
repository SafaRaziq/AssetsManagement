"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { getCompanyInfo } from "@/lib/org";
import { siteUrl } from "@/lib/site";
import { loginSchema, signUpSchema } from "@/lib/validations/auth";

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
 * Supabase's sign-up errors in plain words. Unknown errors keep Supabase's own text.
 * Codes: https://supabase.com/docs/guides/auth/debugging/error-codes
 */
const SIGN_UP_ERRORS: Record<string, string> = {
  // Supabase's built-in e-mail service only sends a few e-mails per hour. The real fix
  // is your own e-mail service (Supabase dashboard → Authentication → Emails → SMTP).
  over_email_send_rate_limit:
    "Too many sign-ups right now, so we can't send the confirmation e-mail. Please try again in an hour, or ask an administrator to add you.",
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

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = signUpSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  const next = safeNextPath(values.next);
  const supabase = await createClient();

  // Only an Administrator brings people in. Once the company exists, an account
  // can only be created from a valid invitation link for THIS e-mail address.
  // (Before that, the very first user signs up and sets up the company.)
  const company = await getCompanyInfo();
  if (company.isSetUp) {
    const token = next.startsWith("/invite/") ? next.slice("/invite/".length) : "";
    const { data: invites } = token ? await supabase.rpc("get_invitation", { p_token: token }) : { data: null };
    const invite = invites?.[0];
    if (!invite || invite.status !== "pending" || invite.email !== parsed.data.email.toLowerCase()) {
      return {
        error: "Accounts are created by your administrator. Ask them to add you or to send you an invitation link.",
        values: { fullName: values.fullName, email: values.email },
      };
    }
  }

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      // Saved in auth.users.raw_user_meta_data; our trigger copies it to profiles.
      data: { full_name: parsed.data.fullName },
      // Where the confirmation e-mail link sends the user.
      emailRedirectTo: siteUrl(`/auth/confirm?next=${encodeURIComponent(next)}`),
    },
  });

  if (error) {
    const message = isConnectionError(error) ? CONNECTION_ERROR : signUpErrorText(error.code, error.message);
    return { error: message, values: { fullName: values.fullName, email: values.email } };
  }

  // If e-mail confirmation is ON (recommended in production) there is no session yet.
  if (!data.session) {
    return {
      success: `We sent a confirmation link to ${parsed.data.email}. Open it to activate your account.`,
    };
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
