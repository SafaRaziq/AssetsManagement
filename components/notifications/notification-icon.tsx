import { NOTIFICATION_STYLE, type NotificationKind } from "@/lib/notifications";
import { cn } from "@/lib/utils";

/** The round coloured icon in front of a notification (one per kind). */
export function NotificationIcon({ kind }: { kind: NotificationKind }) {
  const { icon: Icon, className } = NOTIFICATION_STYLE[kind];
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", className)}>
      <Icon className="size-4" />
    </span>
  );
}
