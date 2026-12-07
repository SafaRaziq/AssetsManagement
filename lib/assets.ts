import type { Enums } from "@/lib/types";

/**
 * Shared constants and small helpers for the asset register (Phase 3).
 * No secrets here: this file may be used by Server and Client Components.
 */

export type AssetStatus = Enums<"asset_status">;

export const ASSET_STATUSES: AssetStatus[] = ["available", "in_use", "under_maintenance", "lost", "disposed"];

export const STATUS_LABELS: Record<AssetStatus, string> = {
  available: "Available",
  in_use: "In use",
  under_maintenance: "Under maintenance",
  lost: "Lost",
  disposed: "Disposed",
};

/**
 * Statuses a manager may pick by hand in the asset form.
 * "In use" is set by check-out (Phase 4) and "Disposed" by the disposal
 * workflow (Phase 6), so they are not offered here. (The database also refuses
 * "In use" without a holder.)
 */
export const EDITABLE_STATUSES = ["available", "under_maintenance", "lost"] as const satisfies AssetStatus[];

/** Storage bucket for asset photos/documents (private, see the Phase 3 migration). */
export const ASSET_FILES_BUCKET = "asset-files";

/** Photos: allowed file types and maximum size (the bucket also enforces 5 MB). */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/** Number of assets per page in the list. */
export const PAGE_SIZE = 20;

/** 4200 + "MYR" -> "MYR 4,200.00" */
export function formatMoney(amount: number | null, currency: string): string {
  if (amount === null) return "—";
  return new Intl.NumberFormat("en-MY", { style: "currency", currency }).format(amount);
}

/** "2027-03-01" -> "1 Mar 2027" (dates are stored without a time zone). */
export function formatDate(date: string | null): string {
  if (!date) return "—";
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** True when a warranty date is in the past. */
export function isExpired(date: string | null): boolean {
  return Boolean(date) && new Date(`${date}T23:59:59`) < new Date();
}
