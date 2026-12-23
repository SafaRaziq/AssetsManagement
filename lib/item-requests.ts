import type { Database } from "@/lib/supabase/database.types";

/**
 * Replacement item and upgrade requests (table item_requests, migration
 * 20261223140100_item_requests.sql). Labels and form settings in ONE place.
 *
 *   replacement = Asset Replacement Item Form: a part / accessory needs replacing
 *                 (charger, battery, mouse…)
 *   upgrade     = Asset Upgrade Request Form: better parts or software (RAM, SSD, OS…)
 *
 * The holder (or an Administrator / ICT Officer for them) sends it, an
 * Administrator / ICT Officer approves it, does the work and fills section F.
 */

export type ItemRequestKind = Database["public"]["Enums"]["item_request_kind"];
export type ItemRequestStatus = Database["public"]["Enums"]["item_request_status"];
export type ItemRequestRow = Database["public"]["Functions"]["item_request_list"]["Returns"][number];

export const ITEM_REQUEST_KINDS: ItemRequestKind[] = ["replacement", "upgrade"];

/**
 * The paper forms: title, form code and effective date printed in the header.
 * Change the codes / dates here to match the company's document control.
 * `prefix` makes the request number, e.g. RPL-0007.
 */
export const ITEM_REQUEST_FORMS: Record<ItemRequestKind, {
  title: string; short: string; code: string; effective: string; prefix: string;
}> = {
  replacement: {
    title: "Asset Replacement Item Form", short: "Replacement item",
    code: "IT/ARIF/002", effective: "2026-12-23", prefix: "RPL",
  },
  upgrade: {
    title: "Asset Upgrade Request Form", short: "Upgrade",
    code: "IT/AURF/003", effective: "2026-12-23", prefix: "UPG",
  },
};

/** The asset request form (printed from /asset-requests), same header style. */
export const ASSET_REQUEST_FORM = { title: "Asset Request Form", code: "IT/ARF/001", effective: "2026-12-23" };

/** "RPL-0007" */
export function itemRequestCode(kind: ItemRequestKind, no: number): string {
  return `${ITEM_REQUEST_FORMS[kind].prefix}-${String(no).padStart(4, "0")}`;
}

/** Section D: the tick boxes of each form (the database checks the same lists). */
export const ITEM_REQUEST_REASONS: Record<ItemRequestKind, { value: string; label: string }[]> = {
  replacement: [
    { value: "damaged", label: "Damaged / Faulty" },
    { value: "lost", label: "Lost / Stolen" },
    { value: "worn_out", label: "Worn Out / End of Life" },
    { value: "other", label: "Other" },
  ],
  upgrade: [
    { value: "ram", label: "RAM Upgrade" },
    { value: "storage", label: "Storage Upgrade" },
    { value: "software", label: "Software / OS Upgrade" },
    { value: "other", label: "Other" },
  ],
};

/** Section E rows as stored in the JSON column `items`. */
export type ReplacementItem = { description: string; qty: number; old_returned: boolean };
export type UpgradeItem = { component: string; current: string; requested: string; qty: number };

/** How many empty rows the form starts with (like the paper form) and the most allowed. */
export const ITEM_ROWS = 4;
export const MAX_ITEM_ROWS = 6;

/** Section F choices. */
export const FULFIL_METHODS: Record<ItemRequestKind, { value: string; label: string }[]> = {
  replacement: [
    { value: "stock", label: "Replace from Stock" },
    { value: "purchase", label: "Purchase New Item" },
  ],
  upgrade: [
    { value: "stock", label: "IT Store" },
    { value: "purchase", label: "Purchase New" },
  ],
};
export const OLD_ITEM_ACTIONS: Record<ItemRequestKind, { value: string; label: string }[]> = {
  replacement: [
    { value: "disposed", label: "Disposed" },
    { value: "repair", label: "Sent for Repair" },
    { value: "it_store", label: "Kept in IT Store" },
  ],
  upgrade: [
    { value: "it_store", label: "Returned to IT Store" },
    { value: "disposed", label: "Disposed" },
    { value: "spare", label: "Kept as Spare" },
  ],
};

export const ITEM_REQUEST_STATUS_LABELS: Record<ItemRequestStatus, string> = {
  pending: "Waiting for approval",
  approved: "Approved, being prepared",
  rejected: "Rejected",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** Badge colour per status. */
export const ITEM_REQUEST_STATUS_STYLE: Record<ItemRequestStatus, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  approved: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  rejected: "bg-destructive/15 text-destructive",
  completed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-muted text-muted-foreground",
};

/** The label of a stored value in one of the lists above ("worn_out" -> "Worn Out / End of Life"). */
export function labelOf(list: { value: string; label: string }[], value: string | null): string {
  return list.find((o) => o.value === value)?.label ?? value ?? "";
}

/** The confidentiality statement the applicant ticks on the printed form (section G). */
export const CONFIDENTIALITY_TEXT =
  "I hereby acknowledge that the applicant is responsible for maintaining the confidentiality of company information and shall not disclose any information to third parties without management approval.";
