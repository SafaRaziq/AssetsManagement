import { BadgeCheck, CircleCheck, CircleX, HandHelping, IdCard, KeyRound, Mail, PackageCheck, PackageOpen, Recycle, ShieldCheck, ShieldQuestion, Undo2, UserPlus, Wrench, type LucideIcon } from "lucide-react";
import { formatTimeAgo } from "@/lib/format";
import type { Database } from "@/lib/supabase/database.types";
import type { createClient } from "@/lib/supabase/server";

/**
 * Notifications (the bell in the top bar and the /notifications page).
 *
 * The DATABASE writes them (triggers in the 20261214090000 migration) when:
 *   - a new user signed up               → every Administrator
 *   - a disposal request waits           → every Administrator (not the requester)
 *   - a disposal request was approved    → the requester + ICT Officers
 *   - a disposal request was rejected    → the requester
 *   - an Administrator sent a message    → the chosen people (send_message)
 *   - someone asks for another role      → every Administrator; decided → the person who asked
 *   - someone registered their own staff record → Administrators + ICT Officers
 *   - someone asks for an asset          → Administrators + ICT Officers; decided → the person who asked
 *     (2026-12-17 migration)
 * (2026-12-15 migration for the last three) and archives the "please act" ones by itself once they have been handled.
 * The app only READS them and lets each user mark read / archive / delete their own.
 */

export type NotificationKind = Database["public"]["Enums"]["notification_kind"];

/** What one notification looks like on screen. `when` is ready-made text ("5 min ago"). */
export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  when: string;
  unread: boolean;
};

/** Icon and colour per kind (add a line here when you add a kind in the database). */
export const NOTIFICATION_STYLE: Record<NotificationKind, { icon: LucideIcon; className: string }> = {
  access_request:    { icon: UserPlus,    className: "bg-primary/15 text-primary" },
  disposal_pending:  { icon: Recycle,     className: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  disposal_approved: { icon: CircleCheck, className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  disposal_rejected: { icon: CircleX,     className: "bg-destructive/15 text-destructive" },
  message:           { icon: Mail,        className: "bg-sky-500/15 text-sky-600 dark:text-sky-400" },
  password_reset:    { icon: KeyRound,    className: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  role_request:      { icon: ShieldQuestion, className: "bg-violet-500/15 text-violet-600 dark:text-violet-400" },
  role_request_decided: { icon: ShieldCheck, className: "bg-violet-500/15 text-violet-600 dark:text-violet-400" },
  employee_registered: { icon: IdCard,    className: "bg-teal-500/15 text-teal-600 dark:text-teal-400" },
  asset_request:     { icon: HandHelping, className: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  asset_request_decided: { icon: PackageCheck, className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  asset_return:      { icon: Undo2,       className: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  asset_return_decided: { icon: PackageOpen, className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  item_request:      { icon: Wrench,      className: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  item_request_decided: { icon: BadgeCheck, className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
};

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Load one user's notifications, newest first. RLS already limits the rows to
 * the logged-in user; the user_id filter just makes that clear.
 */
export async function loadNotifications(
  supabase: Supabase,
  userId: string,
  { archived = false, limit = 100 }: { archived?: boolean; limit?: number } = {},
): Promise<NotificationItem[]> {
  let query = supabase
    .from("notifications")
    .select("id, kind, title, body, created_at, read_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  query = archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);

  const { data } = await query;
  return (data ?? []).map((n) => ({
    id: n.id,
    kind: n.kind,
    title: n.title,
    body: n.body,
    when: formatTimeAgo(n.created_at),
    unread: n.read_at === null,
  }));
}

/** Number on the bell: unread notifications still in the inbox. */
export async function countUnread(supabase: Supabase, userId: string): Promise<number> {
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true }) // head: count only, no rows
    .eq("user_id", userId)
    .is("archived_at", null)
    .is("read_at", null);
  return count ?? 0;
}
