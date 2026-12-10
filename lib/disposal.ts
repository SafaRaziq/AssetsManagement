import type { Enums } from "@/lib/types";

/**
 * Shared constants for the disposal workflow (Phase 6).
 * No secrets here: this file may be used by Server and Client Components.
 *
 *   pending ──approve──▶ approved ──complete──▶ completed  (asset becomes "Disposed")
 *      │                    │
 *      ├──reject──▶ rejected
 *      └──cancel──▶ cancelled ◀──cancel──┘
 */

export type DisposalMethod = Enums<"disposal_method">;
export type DisposalStatus = Enums<"disposal_status">;

export const DISPOSAL_METHODS: DisposalMethod[] = ["sold", "donated", "recycled", "scrapped", "written_off"];
export const DISPOSAL_METHOD_LABELS: Record<DisposalMethod, string> = {
  sold: "Sold",
  donated: "Donated",
  recycled: "Recycled (e-waste)",
  scrapped: "Scrapped",
  written_off: "Written off",
};
/** A short explanation under each choice in the request form. */
export const DISPOSAL_METHOD_HINTS: Record<DisposalMethod, string> = {
  sold: "Sold to a staff member, a buyer or a dealer. Record the amount received when it is done.",
  donated: "Given away for free, e.g. to a school or a charity.",
  recycled: "Handed to a licensed e-waste or recycling company.",
  scrapped: "Broken beyond repair and thrown away.",
  written_off: "Lost, stolen or destroyed: removed from the books without anything leaving the store.",
};

export const DISPOSAL_STATUS_LABELS: Record<DisposalStatus, string> = {
  pending: "Waiting for approval",
  approved: "Approved — to be disposed",
  rejected: "Rejected",
  completed: "Disposed",
  cancelled: "Cancelled",
};

/** Requests that still need someone to act. */
export const OPEN_DISPOSAL_STATUSES: DisposalStatus[] = ["pending", "approved"];

/** Badge colours, readable in light and dark mode (same style as maintenance). */
export const DISPOSAL_STATUS_COLORS: Record<DisposalStatus, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  approved: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  rejected: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  completed: "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200",
  cancelled: "bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400",
};
