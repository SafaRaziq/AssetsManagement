"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, safeNextPath } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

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
