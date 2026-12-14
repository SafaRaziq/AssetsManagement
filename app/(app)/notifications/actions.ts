"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, safeNextPath } from "@/lib/auth";
import { friendlyDbError } from "@/lib/db-errors";
import { formValues, zodErrorState, type FormState } from "@/lib/form";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/lib/types";
import { messageSchema } from "@/lib/validations/notifications";

/**
 * What a user can do with THEIR OWN notifications. RLS only lets them touch
 * their own rows, and only the read_at / archived_at columns (see the migration).
 * Every action refreshes the whole layout, because the bell's number changes.
 */

function refresh() {
  revalidatePath("/", "layout");
}

/** Click on a notification: mark it read and open the page it is about. */
export async function openNotification(id: string) {
  const user = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("link")
    .maybeSingle();
  refresh();
  // The link is written by the database, but stay safe: only paths inside this site.
  redirect(safeNextPath(data?.link, "/notifications"));
}

export async function markAllRead() {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("read_at", null);
  refresh();
}

/** Move to "Archived" (archive = true) or back to the inbox (archive = false). */
export async function archiveNotification(id: string, archive: boolean) {
  const user = await requireUser();
  const supabase = await createClient();
  const now = new Date().toISOString();
  await supabase
    .from("notifications")
    // Archiving also counts as read, so it never comes back as "unread".
    .update(archive ? { archived_at: now, read_at: now } : { archived_at: null })
    .eq("id", id)
    .eq("user_id", user.id);
  refresh();
}

export async function deleteNotification(id: string) {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.from("notifications").delete().eq("id", id).eq("user_id", user.id);
  refresh();
}

/** "Empty archive": delete every archived notification of this user. */
export async function deleteArchived() {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.from("notifications").delete().eq("user_id", user.id).not("archived_at", "is", null);
  refresh();
}

/**
 * Administrators: send a message. It arrives as a notification ("message") for
 * one person, everyone with one role, or everyone. The database function
 * send_message() checks the role again and writes the notifications.
 *
 * The "to" field is one value: "all", "role:<role>" or "user:<user id>".
 */
export async function sendMessage(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const { role } = await requireOrg();
  if (!can(role, "sendMessages")) return { error: "Only Administrators can send messages.", values };

  const parsed = messageSchema.safeParse(values);
  if (!parsed.success) return zodErrorState(parsed.error, values);
  const { to, title, body } = parsed.data;

  const supabase = await createClient();
  const { data: count, error } = await supabase.rpc("send_message", {
    p_title: title,
    p_body: body,
    // NULL = "not limited to one person / one role". Cast: the generator types these as non-null.
    p_to_user: (to.startsWith("user:") ? to.slice(5) : null) as string,
    p_to_role: (to.startsWith("role:") ? to.slice(5) : null) as OrgRole,
  });
  if (error) return { error: friendlyDbError(error), values };

  refresh();
  // Keep "to" so the next message can go to the same people; clear the text.
  return { success: `Message sent to ${count} ${count === 1 ? "person" : "people"}.`, values: { to } };
}
