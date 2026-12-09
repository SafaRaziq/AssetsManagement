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

/* ------------------------------------------------------------------ */
/* Sections: every category belongs to one (see the migration          */
/* 20261207110000_sections_brands_employees.sql). The menu shows one   */
/* list per section, at /assets/section/<slug>.                        */
/* ------------------------------------------------------------------ */
export type AssetSection = Enums<"asset_section">;

export const SECTIONS: { value: AssetSection; slug: string; label: string }[] = [
  { value: "it", slug: "it", label: "IT assets" },
  { value: "vehicle", slug: "vehicles", label: "Company vehicles" },
  { value: "machinery", slug: "machinery", label: "Machinery" },
  { value: "furniture", slug: "furniture", label: "Furniture" },
  { value: "office_equipment", slug: "office-equipment", label: "Office equipment" },
];

/**
 * Example text (placeholders) for the asset form, per section, so a car never
 * shows "Dell Latitude". `none` is used before a category is chosen.
 * To change a hint, edit the text here: the form in
 * components/assets/asset-form.tsx reads it from this table.
 */
export const SECTION_HINTS: Record<AssetSection | "none", { name: string; serial: string; supplier: string }> = {
  none:             { name: "Choose a category first",          serial: "Serial number",         supplier: "Supplier name" },
  it:               { name: "e.g. Dell Latitude 5440",          serial: "e.g. 5CD1234XYZ",       supplier: "e.g. ABC Computer Sdn Bhd" },
  vehicle:          { name: "e.g. Toyota Hilux 2.4 (WXY 1234)", serial: "e.g. chassis no. MR0FB8CD...", supplier: "e.g. UMW Toyota Motor" },
  machinery:        { name: "e.g. Diesel generator 50 kVA",     serial: "e.g. GEN-2024-00871",   supplier: "e.g. XYZ Engineering Sdn Bhd" },
  furniture:        { name: "e.g. Office desk 1.5 m (oak)",     serial: "Usually none",          supplier: "e.g. Office Furniture Sdn Bhd" },
  office_equipment: { name: "e.g. Canon imageRUNNER 2630",      serial: "e.g. XLM12345",         supplier: "e.g. Office Solutions Sdn Bhd" },
};

export const SECTION_LABELS =Object.fromEntries(SECTIONS.map((s) => [s.value, s.label])) as Record<AssetSection, string>;

/** "vehicles" -> the vehicle section, or undefined for an unknown slug. */
export function sectionBySlug(slug: string) {
  return SECTIONS.find((s) => s.slug === slug);
}

/** The vehicle section -> "vehicles" (for links). */
export function sectionSlug(value: AssetSection): string {
  return SECTIONS.find((s) => s.value === value)!.slug;
}
