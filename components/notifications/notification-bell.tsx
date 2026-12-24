"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { markAllRead, openNotification } from "@/app/(app)/notifications/actions";
import { NotificationIcon } from "@/components/notifications/notification-icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { NotificationItem } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/language-provider";

/**
 * The bell in the top bar. The red number = unread notifications.
 * Clicking opens a short list of the newest ones (loaded by app/(app)/layout.tsx);
 * clicking one marks it read and opens the page it is about.
 * Archive / delete are on the full page (/notifications).
 */
export function NotificationBell({ latest, unread }: { latest: NotificationItem[]; unread: number }) {
  const [pending, startTransition] = useTransition();
  const t = useT();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={t("Notifications ({n} unread)", { n: unread })} title={t("Notifications")}>
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-4 font-semibold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-3 py-2">
          <DropdownMenuLabel className="p-0 text-sm">{t("Notifications")}</DropdownMenuLabel>
          {unread > 0 && (
            <button
              type="button"
              disabled={pending}
              onClick={() => startTransition(() => markAllRead())}
              className="flex items-center gap-1 text-xs text-primary hover:underline disabled:opacity-50"
            >
              <CheckCheck className="size-3.5" /> Mark all read
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="my-0" />

        {latest.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">{t("You're all caught up.")}</p>
        ) : (
          <div className="max-h-96 overflow-y-auto py-1">
            {latest.map((n) => (
              <DropdownMenuItem
                key={n.id}
                disabled={pending}
                // Mark read + open the page (the Server Action redirects).
                onSelect={() => startTransition(() => openNotification(n.id))}
                className="items-start gap-3 rounded-none px-3 py-2.5"
              >
                <NotificationIcon kind={n.kind} />
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm", n.unread ? "font-semibold" : "text-muted-foreground")}>{t(n.title)}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground/80">{n.when}</p>
                </div>
                {n.unread && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
              </DropdownMenuItem>
            ))}
          </div>
        )}

        <DropdownMenuSeparator className="my-0" />
        <DropdownMenuItem asChild className="justify-center rounded-none py-2 text-sm font-medium text-primary">
          <Link href="/notifications">{t("See all notifications")}</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
