import Link from "next/link";
import { BellOff, Send } from "lucide-react";
import { openNotification } from "@/app/(app)/notifications/actions";
import { NotificationActions, NotificationBulkAction } from "@/components/notifications/notification-actions";
import { ButtonDialog } from "@/components/app/button-dialog";
import { NotificationIcon } from "@/components/notifications/notification-icon";
import { SendMessageForm } from "@/components/notifications/send-message-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { countUnread, loadNotifications } from "@/lib/notifications";
import { requireOrg } from "@/lib/org";
import { ROLE_LABELS, can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Notifications" };

/**
 * All notifications of the logged-in user, in two tabs:
 * Inbox (?view=inbox, default) and Archived (?view=archived).
 * Each one can be opened, archived / moved back, or deleted.
 * Administrators also get "Send message" (to everyone, a role or one person).
 */
export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const t = await getT(); // English / Malay (lib/i18n)
  const user = await requireUser();
  const { view: viewParam } = await searchParams;
  const view = viewParam === "archived" ? "archived" : "inbox";

  const { organization, role } = await requireOrg();
  const canSend = can(role, "sendMessages");

  const supabase = await createClient();
  // Administrators: the active members they can write to (themselves left out).
  const membersQuery = canSend
    ? supabase
        .from("organization_members")
        .select("user_id, role, profile:profiles!organization_members_user_id_fkey(full_name, email)")
        .eq("organization_id", organization.id)
        .eq("status", "active")
        .neq("user_id", user.id)
    : null;
  const [items, unread, membersResult] = await Promise.all([
    loadNotifications(supabase, user.id, { archived: view === "archived" }),
    countUnread(supabase, user.id),
    membersQuery,
  ]);
  const members = (membersResult?.data ?? [])
    .map((m) => ({
      userId: m.user_id,
      name: m.profile?.full_name || m.profile?.email || t("Unknown"),
      roleLabel: t(ROLE_LABELS[m.role]),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const tabs = [
    { view: "inbox", label: unread > 0 ? t("Inbox ({n} new)", { n: unread }) : t("Inbox") },
    { view: "archived", label: t("Archived") },
  ];

  return (
    <div className="grid max-w-3xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("Notifications")}</h1>
          <p className="text-muted-foreground">
            {t("Only important messages. Handled requests move to Archived by themselves.")}
          </p>
        </div>
        {canSend && (
          <ButtonDialog
            trigger={<Button><Send /> {t("Send message")}</Button>}
            title="Send a message"
            description="It arrives in their notifications (the bell at the top)."
          >
            <SendMessageForm members={members} />
          </ButtonDialog>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex gap-1 rounded-lg bg-muted p-1">
          {tabs.map((tab) => (
            <Link
              key={tab.view}
              href={tab.view === "inbox" ? "/notifications" : "/notifications?view=archived"}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium",
                view === tab.view ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        {(view === "archived" ? items.length > 0 : unread > 0) && <NotificationBulkAction view={view} />}
      </div>

      <Card className="py-0">
        <CardContent className="p-0">
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-14 text-center text-muted-foreground">
              <BellOff className="size-8" />
              <p>{t(view === "inbox" ? "You're all caught up." : "Nothing archived.")}</p>
            </div>
          ) : (
            <ul className="divide-y">
              {items.map((n) => (
                <li key={n.id} className={cn("flex items-start gap-3 px-4 py-3", n.unread && "bg-primary/5")}>
                  <NotificationIcon kind={n.kind} />
                  {/* Clicking the text marks it read and opens the page it is about. */}
                  <form action={openNotification.bind(null, n.id)} className="min-w-0 flex-1">
                    <button type="submit" className="w-full text-left">
                      <p className={cn("text-sm", n.unread ? "font-semibold" : "font-medium")}>
                        {t(n.title) /* fixed titles from the database triggers are in the dictionary */}
                        {n.unread && <span className="ml-2 inline-block size-2 rounded-full bg-primary align-middle" aria-label={t("Unread")} />}
                      </p>
                      <p className="text-sm whitespace-pre-line text-muted-foreground">{n.body}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground/80">{n.when}</p>
                    </button>
                  </form>
                  <NotificationActions id={n.id} archived={view === "archived"} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
