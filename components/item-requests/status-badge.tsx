import { getT } from "@/lib/i18n/server";
import { ITEM_REQUEST_STATUS_LABELS, ITEM_REQUEST_STATUS_STYLE, type ItemRequestStatus } from "@/lib/item-requests";
import { cn } from "@/lib/utils";

/** Coloured status pill of a replacement / upgrade request (server component). */
export async function ItemRequestStatusBadge({ status }: { status: ItemRequestStatus }) {
  const t = await getT();
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", ITEM_REQUEST_STATUS_STYLE[status])}>
      {t(ITEM_REQUEST_STATUS_LABELS[status])}
    </span>
  );
}
