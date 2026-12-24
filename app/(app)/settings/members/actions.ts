"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { requireOrg } from "@/lib/org";
import { assignableRoles, can } from "@/lib/permissions";
import { siteUrl } from "@/lib/site";
import type { OrgRole } from "@/lib/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { addUserSchema, editMemberSchema, inviteSchema, resetPasswordSchema, updateMemberSchema } from "@/lib/validations/member";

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

/**
 * Approve (with a role) or reject a self sign-up. The database function
 * decide_access_request() checks that the caller is an Administrator and
 * creates the membership in the same step.
 * (It also archives the "new user waiting" notifications.)
 */
export async function decideAccessRequest(
  requestId: string,
  approve: boolean,
  role: OrgRole = "staff",
): Promise<{ error?: string }> {
  const { role: myRole } = await requireOrg();
  if (!can(myRole, "manageMembers")) return { error: "Only Administrators can approve new users." };
  if (approve && !assignableRoles(myRole).includes(role)) return { error: "You cannot give this role." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_access_request", {
    p_request_id: requestId,
    p_approve: approve,
    p_role: role,
  });
  if (error) return { error: error.message };
  // The whole layout: the bell's number changes too.
  revalidatePath("/", "layout");
  return {};
}

/* -------------------------------------------------------------------------- */
/* Admin user management: add a user with a password, edit a user's account.  */
/* These need the admin (secret key) client, which bypasses RLS, so every     */
/* permission is checked here in code first.                                  */
/* -------------------------------------------------------------------------- */

/**
 * Administrator creates a login account for a colleague and adds them to the
 * current organization in one step (no e-mail needed). The admin tells the
 * colleague the first password; they can change it later in "My profile".
 */
export async function addUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const { organization, role } = await requireOrg();
  const values = formValues(formData);
  const safeValues = { ...values };
  delete safeValues.password; // never echo the password back to the browser

  if (!can(role, "manageMembers")) return { error: "Only Administrators can add users." };
  const parsed = addUserSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, safeValues);
  if (!assignableRoles(role).includes(parsed.data.role)) {
    return { error: "You are not allowed to give this role.", values: safeValues };
  }

  const admin = createAdminClient();

  // 1. Create the login account (e-mail marked as confirmed, so they can log in now).
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.fullName }, // our trigger copies this to profiles
  });
  if (createError) {
    if (createError.code === "email_exists") {
      return {
        error: "This e-mail already has an account. Use \"Invite\" instead, so they can join with their own password.",
        values: safeValues,
      };
    }
    return { error: createError.message, values: safeValues };
  }

  // 2. Add the new account to this organization with the chosen role.
  const { error: memberError } = await admin.from("organization_members").insert({
    organization_id: organization.id,
    user_id: created.user.id,
    role: parsed.data.role,
    job_title: parsed.data.jobTitle || null,
    invited_by: user.id,
  });
  if (memberError) {
    // Undo step 1 so we don't leave an account that belongs to no organization.
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: memberError.message, values: safeValues };
  }

  revalidatePath(MEMBERS_PATH);
  return { success: `${parsed.data.fullName} can now log in with ${parsed.data.email} and the password you set.` };
}

/**
 * Administrator edits a member: job title (always), and name/password (only if
 * the member belongs to NO other organization: a person's login account is
 * shared by all their organizations, so an admin of one company must not be
 * able to take over an account that is also used at another company).
 */
export async function editMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const { organization, role } = await requireOrg();
  const values = formValues(formData);
  const safeValues = { ...values };
  delete safeValues.newPassword; // never echo the password back to the browser

  if (!can(role, "manageMembers")) return { error: "Only Administrators can edit users." };
  const parsed = editMemberSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, safeValues);

  const supabase = await createClient();

  // Load the member with the normal client: RLS makes sure it is in OUR organization.
  const { data: member } = await supabase
    .from("organization_members")
    .select("user_id, role, profile:profiles!organization_members_user_id_fkey(full_name)")
    .eq("id", parsed.data.memberId)
    .eq("organization_id", organization.id)
    .maybeSingle();
  if (!member) return { error: "Member not found.", values: safeValues };
  if (member.user_id === user.id) {
    return { error: "To edit your own account, use \"My profile\".", values: safeValues };
  }
  // Job title belongs to this organization only: RLS allows Administrators to update it.
  const { error: titleError } = await supabase
    .from("organization_members")
    .update({ job_title: parsed.data.jobTitle || null })
    .eq("id", parsed.data.memberId);
  if (titleError) return { error: titleError.message, values: safeValues };

  const nameChanged = parsed.data.fullName !== (member.profile?.full_name ?? "");
  const passwordChanged = parsed.data.newPassword !== "";

  if (nameChanged || passwordChanged) {
    const admin = createAdminClient();

    // Does this person also belong to another organization?
    const { count, error: countError } = await admin
      .from("organization_members")
      .select("id", { count: "exact", head: true })
      .eq("user_id", member.user_id)
      .neq("organization_id", organization.id);
    if (countError) return { error: countError.message, values: safeValues };
    if ((count ?? 0) > 0) {
      return {
        error: "Job title saved. This user also belongs to another organization, so only they can change their name or password (in \"My profile\").",
        values: safeValues,
      };
    }

    if (nameChanged) {
      const { error } = await admin
        .from("profiles").update({ full_name: parsed.data.fullName }).eq("id", member.user_id);
      if (error) return { error: error.message, values: safeValues };
    }
    const { error: authError } = await admin.auth.admin.updateUserById(member.user_id, {
      ...(passwordChanged && { password: parsed.data.newPassword }),
      ...(nameChanged && { user_metadata: { full_name: parsed.data.fullName } }),
    });
    if (authError) return { error: authError.message, values: safeValues };
    // A new password also answers an open "Forgot password?" request of this person.
    if (passwordChanged) await supabase.rpc("close_password_reset", { p_user_id: member.user_id, p_done: true });
  }

  revalidatePath(MEMBERS_PATH);
  return {
    success: passwordChanged ? "User updated. Tell them their new password." : "User updated.",
    values: safeValues,
  };
}

/**
 * Approve or decline a member's request for another role ("Role change requests"
 * card). decide_role_request() in the database checks that the caller is an
 * Administrator, changes the role and tells the member (notification).
 */
export async function decideRoleRequest(
  requestId: string,
  approve: boolean,
  note?: string,
): Promise<{ error?: string }> {
  const { role: myRole } = await requireOrg();
  if (!can(myRole, "manageMembers")) return { error: "Only Administrators can decide role requests." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_role_request", {
    p_request_id: requestId,
    p_approve: approve,
    p_note: (note?.trim() || null) as string, // NULL = no note (generator types it as non-null)
  });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

/* ---------------------------------------------------------------------------
 * "Forgot password?" requests (card "Password reset requests").
 * ------------------------------------------------------------------------- */

/**
 * Set a new password for someone who forgot theirs, then close their request
 * (close_password_reset() also moves the notifications to Archived).
 * Same safety checks as editMember: Administrators only, not their own account,
 * only a member of THIS company who belongs to no other organization.
 */
export async function resetForgottenPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const { organization, role } = await requireOrg();
  if (!can(role, "manageMembers")) return { error: "Only Administrators can set passwords." };

  const parsed = resetPasswordSchema.safeParse(formValues(formData));
  // Never echo the password back to the browser: no values in the answer.
  if (!parsed.success) return zodErrorState(parsed.error);
  if (parsed.data.userId === user.id) return { error: 'To change your own password, use "My profile".' };

  const supabase = await createClient();
  // RLS: only finds the member when they are in OUR organization.
  const { data: member } = await supabase
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", organization.id)
    .eq("user_id", parsed.data.userId)
    .maybeSingle();
  if (!member) return { error: "Member not found." };

  const admin = createAdminClient();
  const { count, error: countError } = await admin
    .from("organization_members")
    .select("id", { count: "exact", head: true })
    .eq("user_id", member.user_id)
    .neq("organization_id", organization.id);
  if (countError) return { error: countError.message };
  if ((count ?? 0) > 0) return { error: "This user also belongs to another organization, so only they can change their password." };

  const { error: authError } = await admin.auth.admin.updateUserById(member.user_id, { password: parsed.data.newPassword });
  if (authError) return { error: authError.message };

  const { error } = await supabase.rpc("close_password_reset", { p_user_id: member.user_id, p_done: true });
  if (error) return { error: error.message };

  revalidatePath(MEMBERS_PATH);
  revalidatePath("/", "layout"); // the badge next to "Users & members"
  return { success: "New password set. Give it to them; they can change it later in My profile." };
}

/** Close a request without changing the password (e.g. the person remembered it). */
export async function dismissPasswordReset(userId: string): Promise<{ error?: string }> {
  const { role } = await requireOrg();
  if (!can(role, "manageMembers")) return { error: "Only Administrators can do this." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("close_password_reset", { p_user_id: userId, p_done: false });
  if (error) return { error: error.message };
  revalidatePath(MEMBERS_PATH);
  revalidatePath("/", "layout");
  return {};
}
