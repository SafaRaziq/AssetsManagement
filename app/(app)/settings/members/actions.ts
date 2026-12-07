"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { requireOrg } from "@/lib/org";
import { assignableRoles } from "@/lib/permissions";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { inviteSchema, updateMemberSchema } from "@/lib/validations/member";

/**
 * Member & invitation management. Every action re-checks on the server, and
 * RLS in the database is the final guard (see the phase-1 migration).
 */

const MEMBERS_PATH = "/settings/members";

export async function inviteMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const { organization, role } = await requireOrg();
  const values = formValues(formData);
  const parsed = inviteSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);

  if (!assignableRoles(role).includes(parsed.data.role)) {
    return { error: "You are not allowed to invite users with this role.", values };
  }

  const supabase = await createClient();

  // Is this person already a member?
  const { data: existing } = await supabase
    .from("organization_members")
    .select("id, profile:profiles!organization_members_user_id_fkey!inner(email)")
    .eq("organization_id", organization.id)
    .eq("profile.email", parsed.data.email)
    .maybeSingle();
  if (existing) return { error: `${parsed.data.email} is already a member.`, values };

  const { data: invite, error } = await supabase
    .from("invitations")
    .insert({
      organization_id: organization.id,
      email: parsed.data.email,
      role: parsed.data.role,
      invited_by: user.id,
    })
    .select("token")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { error: "There is already a pending invitation for this e-mail.", values };
    }
    return { error: error.message, values };
  }

  revalidatePath(MEMBERS_PATH);
  return {
    success: `Invitation created. Send this link to ${parsed.data.email}: ${siteUrl(`/invite/${invite.token}`)}`,
  };
}

/** Change a member's role or status. Returns an error message or nothing. */
export async function updateMember(input: {
  memberId: string;
  role?: string;
  status?: string;
}): Promise<{ error?: string }> {
  const { role: myRole } = await requireOrg();
  const parsed = updateMemberSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid request." };
  if (parsed.data.role && !assignableRoles(myRole).includes(parsed.data.role)) {
    return { error: "You are not allowed to give this role." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_members")
    .update({
      ...(parsed.data.role && { role: parsed.data.role }),
      ...(parsed.data.status && { status: parsed.data.status }),
    })
    .eq("id", parsed.data.memberId)
    .select("id");

  if (error) return { error: error.message };
  if (!data?.length) return { error: "You don't have permission to change this member." };
  revalidatePath(MEMBERS_PATH);
  return {};
}

export async function removeMember(memberId: string): Promise<{ error?: string }> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_members")
    .delete()
    .eq("id", memberId)
    .select("user_id");

  if (error) return { error: error.message };
  if (!data?.length) return { error: "You don't have permission to remove this member." };

  // If you removed yourself (left the organization), go somewhere you still have access.
  if (data[0].user_id === user.id) {
    revalidatePath("/", "layout");
    redirect("/dashboard");
  }
  revalidatePath(MEMBERS_PATH);
  return {};
}

export async function revokeInvitation(invitationId: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invitations")
    .update({ status: "revoked" })
    .eq("id", invitationId)
    .eq("status", "pending")
    .select("id");

  if (error) return { error: error.message };
  if (!data?.length) return { error: "Invitation not found or no permission." };
  revalidatePath(MEMBERS_PATH);
  return {};
}
