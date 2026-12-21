import type { Enums } from "@/lib/types";

/**
 * Shared constants for maintenance records (Phase 5).
 * No secrets here: this file may be used by Server and Client Components.
 */

export type MaintenanceType = Enums<"maintenance_type">;
export type MaintenanceStatus = Enums<"maintenance_status">;

export const MAINTENANCE_TYPES: MaintenanceType[] = ["repair", "scheduled"];
export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceType, string> = {
  repair: "Repair",
  scheduled: "Scheduled service",
};

/** In the order a job goes through them. */
export const MAINTENANCE_STATUSES: MaintenanceStatus[] = ["scheduled", "in_progress", "completed", "cancelled"];
export const MAINTENANCE_STATUS_LABELS: Record<MaintenanceStatus, string> = {
  scheduled: "Scheduled",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** Jobs that still need work (shown first on the Maintenance page). */
export const OPEN_STATUSES: MaintenanceStatus[] = ["scheduled", "in_progress"];

/** Badge colours, readable in light and dark mode (same style as the asset status badges). */
export const MAINTENANCE_STATUS_COLORS: Record<MaintenanceStatus, string> = {
  scheduled: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  in_progress: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  completed: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  cancelled: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

/** "Next service due" counts as "due soon" when it is this many days away or less. */
export const DUE_SOON_DAYS = 30;

/** Today as "2026-12-08" (dates are stored without a time zone). */
export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** "2026-12-08" + 30 days -> "2027-01-07" */
export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Photos of the work: before, during and after a job.
// ---------------------------------------------------------------------------
export type PhotoStage = Enums<"maintenance_photo_stage">;

export const PHOTO_STAGES: PhotoStage[] = ["before", "during", "after"];

/** Name + a short hint of what to photograph, shown above each column. */
export const PHOTO_STAGE_INFO: Record<PhotoStage, { label: string; hint: string; color: string }> = {
  before: { label: "Before", hint: "The asset's condition and the problem, before any work starts.",
    color: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300" },
  during: { label: "During", hint: "The work in progress: parts opened, replaced or repaired.",
    color: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  after: { label: "After", hint: "The finished result: the asset working again.",
    color: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" },
};

/** The stage that fits the job right now (highlighted as "Now" on the job page). */
export function stageForStatus(status: MaintenanceStatus): PhotoStage {
  return status === "scheduled" ? "before" : status === "in_progress" ? "during" : "after";
}

/** Also checked by the database (trigger check_maintenance_photo). */
export const MAX_PHOTOS_PER_STAGE = 10;

/** Photos are made smaller in the browser before upload: longest side in pixels. */
export const PHOTO_MAX_SIDE = 1600;
