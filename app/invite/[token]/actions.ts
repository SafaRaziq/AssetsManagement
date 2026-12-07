"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/form";
import { setCurrentOrgCookie } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";

export async function acceptInvitation(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const token = String(formData.get("token") ?? "");
  const supabase = await createClient();

  // The database function checks: token valid, not expired, e-mail matches.
  const { data: orgId, error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error || !orgId) return { error: error?.message ?? "Could not accept invitation." };

  await setCurrentOrgCookie(orgId);
  revalidatePath("/", "layout");
  redirect("/dashboard");
}
