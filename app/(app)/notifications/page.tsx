import Link from "next/link";
import { BellOff } from "lucide-react";
import { openNotification } from "@/app/(app)/notifications/actions";
import { NotificationActions, NotificationBulkAction } from "@/components/notifications/notification-actions";
import { NotificationIcon } from "@/components/notifications/notification-icon";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { countUnread, loadNotifications } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata = { title: "Notifications" };

/**
 * All notifications of the logged-in user, in two tabs:
 * Inbox (?view=inbox, default) and Archived (?view=archived).
 * Each one can be opened, archived / moved back, or deleted.
 */
export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const user = await requireUser();
  const { view: viewParam } = await searchParams;
  const view = viewParam === "archived" ? "archived" : "inbox";

  const supabase = await createClient();
  const [items, unread] = await Promise.all([
    loadNotifications(supabase, user.id, { archived: view === "archived" }),
    countUnread(supabase, user.id),
  ]);

  const tabs = [
    { view: "inbox", label: unread > 0 ? `Inbox (${unread} new)` : "Inbox" },
    { view: "archived", label: "Archived" },
  ];

  return (
    <div className="grid max-w-3xl gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Notifications</h1>
        <p className="text-muted-foreground">
          Only important messages. Handled requests move to Archived by themselves.
        </p>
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
              <p>{view === "inbox" ? "You're all caught up." : "Nothing archived."}</p>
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
                        {n.title}
                        {n.unread && <span className="ml-2 inline-block size-2 rounded-full bg-primary align-middle" aria-label="Unread" />}
                      </p>
                      <p className="text-sm text-muted-foreground">{n.body}</p>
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
