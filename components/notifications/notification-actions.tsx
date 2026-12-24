"use client";

import { useTransition } from "react";
import { Archive, ArchiveRestore, CheckCheck, Trash2 } from "lucide-react";
import {
  archiveNotification, deleteArchived, deleteNotification, markAllRead,
} from "@/app/(app)/notifications/actions";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/i18n/language-provider";

/** Archive (or restore) and Delete buttons of ONE notification on /notifications. */
export function NotificationActions({ id, archived }: { id: string; archived: boolean }) {
  const t = useT();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex shrink-0 gap-1">
      <Button
        variant="ghost" size="icon" className="size-8" disabled={pending}
        title={archived ? "Move back to inbox" : "Archive"}
        aria-label={archived ? "Move back to inbox" : "Archive"}
        onClick={() => startTransition(() => archiveNotification(id, !archived))}
      >
        {archived ? <ArchiveRestore /> : <Archive />}
      </Button>
      <Button
        variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" disabled={pending}
        title={t("Delete")} aria-label={t("Delete")}
        onClick={() => {
          if (confirm("Delete this notification? This cannot be undone.")) startTransition(() => deleteNotification(id));
        }}
      >
        <Trash2 />
      </Button>
    </div>
  );
}

/** Buttons at the top of the list: "Mark all as read" (inbox) or "Empty archive" (archived). */
export function NotificationBulkAction({ view }: { view: "inbox" | "archived" }) {
  const t = useT();
  const [pending, startTransition] = useTransition();

  if (view === "inbox") {
    return (
      <Button variant="outline" size="sm" disabled={pending} onClick={() => startTransition(() => markAllRead())}>
        <CheckCheck /> {t("Mark all as read")}</Button>
    );
  }
  return (
    <Button
      variant="outline" size="sm" className="text-destructive hover:text-destructive" disabled={pending}
      onClick={() => {
        if (confirm("Delete ALL archived notifications? This cannot be undone.")) startTransition(() => deleteArchived());
      }}
    >
      <Trash2 /> Empty archive
    </Button>
  );
}
