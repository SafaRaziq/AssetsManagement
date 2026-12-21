import type { Enums } from "@/lib/types";

/**
 * Shared constants for asset requests (2026-12-17).
 * No secrets here: this file may be used by Server and Client Components.
 *
 *   pending ──approve──▶ approved   (the asset is handed to the requester)
 *      │    ──reject───▶ rejected
 *      └────cancel─────▶ cancelled
 *
 * Which assets can be asked for: those with the "Open for asset requests" tick
 * (assets.requestable, set on the asset's Edit page) that are Available, i.e.
 * in the store and held by nobody. See the 20261217100100 migration.
 */

export type AssetRequestStatus = Enums<"asset_request_status">;

export const ASSET_REQUEST_STATUS_LABELS: Record<AssetRequestStatus, string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export const ASSET_REQUEST_STATUS_COLORS: Record<AssetRequestStatus, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  rejected: "bg-destructive/15 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
};

/** One asset offered on the Asset requests page (from requestable_assets()). */
export type RequestableAsset = {
  id: string;
  asset_tag: string;
  name: string;
  category: string;
  brand: string | null;
  model: string | null;
  location: string | null;
  section: Enums<"asset_section">;
  /** The category's extra fields, e.g. { cpu: "...", ram_gb: 16 } for a laptop. */
  specs: Record<string, unknown>;
  photo_path: string | null;
  /** Signed URL of the photo (made on the server), or null: then a picture of the category is shown. */
  photo_url: string | null;
  /** Someone already asked: waiting for approval. */
  requested: boolean;
  requested_by_me: boolean;
};

/**
 * Can this asset be requested right now? Used by the "Request this asset"
 * button on the asset page. Returns null when it can, otherwise the reason
 * shown in the "Not available" pop-up. (The database checks the same again.)
 */
export function whyNotRequestable(asset: {
  requestable: boolean;
  status: Enums<"asset_status">;
  assigned_employee_id: string | null;
}, pending: { mine: boolean } | null): string | null {
  if (!asset.requestable) {
    return "This asset is not available for request. Only assets that the ICT team has opened for requests can be asked for.";
  }
  if (asset.status !== "available" || asset.assigned_employee_id) {
    return "This asset is not available for request right now: it is in use, under maintenance, damaged or not in the store.";
  }
  if (pending) {
    return pending.mine
      ? "You have already asked for this asset. Wait for the answer (see Asset requests)."
      : "Someone else has already asked for this asset. It is waiting for approval.";
  }
  return null;
}

/** Specs worth showing on a card, in this order (custom field keys of Laptop / Desktop). */
export const SPEC_KEYS: { key: string; label: (v: unknown) => string }[] = [
  { key: "cpu", label: (v) => String(v) },
  { key: "ram_gb", label: (v) => `${v} GB RAM` },
  { key: "storage", label: (v) => String(v) },
  { key: "os_version", label: (v) => String(v) },
];
