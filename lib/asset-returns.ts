import type { Enums } from "@/lib/types";

/**
 * Shared constants for asset returns (2026-12-23).
 * No secrets here: this file may be used by Server and Client Components.
 *
 * The person who holds an asset asks to return it to HQ and says why; an
 * Administrator / ICT Officer confirms when it is back. See the
 * 20261223100100_asset_returns migration.
 *
 *   pending ──receive──▶ received   (back at HQ; for repair it becomes Damaged)
 *      │    ──reject───▶ rejected   (the person keeps it)
 *      └────cancel─────▶ cancelled
 */

export type AssetReturnReason = Enums<"asset_return_reason">;
export type AssetReturnStatus = Enums<"asset_return_status">;

/** The reasons, in the order shown in the pop-up. */
export const RETURN_REASONS: AssetReturnReason[] = ["repair", "upgrade", "not_needed", "leaving", "other"];

export const RETURN_REASON_LABELS: Record<AssetReturnReason, string> = {
  repair: "Needs repair",
  upgrade: "Upgrade / replacement",
  not_needed: "No longer needed",
  leaving: "Leaving the company / changing job",
  other: "Other reason",
};

export const RETURN_STATUS_LABELS: Record<AssetReturnStatus, string> = {
  pending: "Waiting for ICT",
  received: "Received",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export const RETURN_STATUS_COLORS: Record<AssetReturnStatus, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  received: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  rejected: "bg-destructive/15 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
};

/** Where returned assets usually go: the room with this name is chosen first. */
export const DEFAULT_RETURN_ROOM = "IT Store";
