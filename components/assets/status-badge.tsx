import { Badge } from "@/components/ui/badge";
import { STATUS_LABELS, type AssetStatus } from "@/lib/assets";
import { cn } from "@/lib/utils";
import { Tr } from "@/components/i18n/tr";

/** Colour per status, readable in light and dark mode. */
const COLORS: Record<AssetStatus, string> = {
  available: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  in_use: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  under_maintenance: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  // Violet (not orange): an orange next to Lost's red is too hard to tell apart.
  damaged: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  lost: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  disposed: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

export function StatusBadge({ status }: { status: AssetStatus }) {
  return <Badge variant="outline" className={cn("border-transparent", COLORS[status])}><Tr>{STATUS_LABELS[status]}</Tr></Badge>;
}
