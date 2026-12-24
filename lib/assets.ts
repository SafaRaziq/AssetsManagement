import { Armchair, Car, Factory, Laptop, Printer, type LucideIcon } from "lucide-react";
import type { Enums } from "@/lib/types";

/**
 * Shared constants and small helpers for the asset register (Phase 3).
 * No secrets here: this file may be used by Server and Client Components.
 */

export type AssetStatus = Enums<"asset_status">;

/**
 * Asset statuses, in this order everywhere (lists, filters, charts):
 *   Available          in the store, nobody holds it, it works
 *   In use             an employee holds it
 *   Under maintenance  a repair / service job is In progress (set by the job)
 *   Damaged            does not work and is not being repaired yet
 *   Lost               cannot be found
 *   Disposed           gone for good (only through the disposal workflow)
 */
export const ASSET_STATUSES: AssetStatus[] = ["available", "in_use", "under_maintenance", "damaged", "lost", "disposed"];

export const STATUS_LABELS: Record<AssetStatus, string> = {
  available: "Available",
  in_use: "In use",
  under_maintenance: "Under maintenance",
  damaged: "Damaged",
  lost: "Lost",
  disposed: "Disposed",
};

/**
 * Statuses a manager may pick by hand in the asset form. "Disposed" is set only
 * by the disposal workflow. Which ones the form offers depends on the holder
 * (statusChoices below); the database refuses the impossible ones anyway:
 * "In use" without a holder, "Available" with a holder.
 */
export const EDITABLE_STATUSES = ["available", "in_use", "under_maintenance", "damaged", "lost"] as const satisfies AssetStatus[];

/**
 * The statuses the form offers. Someone (a person or a department) holds the asset -> it can stay In use or
 * become Damaged / Lost (the holder is kept). Nobody holds it -> Available instead
 * of In use ("In use" is set by Relocate, when it is given to someone).
 */
export function statusChoices(hasHolder: boolean): AssetStatus[] {
  return hasHolder
    ? ["in_use", "under_maintenance", "damaged", "lost"]
    : ["available", "under_maintenance", "damaged", "lost"];
}

/**
 * Who holds an asset, as one line of text. The holder is a PERSON
 * (assets.assigned_employee_id) or a whole DEPARTMENT for shared things like a
 * printer or a Wi-Fi point (assets.assigned_department_id), never both.
 *   holderLabel({ full_name: "Aiman" }, null)          -> "Aiman"
 *   holderLabel(null, { name: "Administration" }, t)   -> "Administration (shared)"
 *   holderLabel(null, null)                            -> null (nobody: a spare)
 */
export function holderLabel(
  person: { full_name: string } | null | undefined,
  department: { name: string } | null | undefined,
  t: (text: string) => string = (text) => text,
): string | null {
  if (person) return person.full_name;
  if (department) return `${department.name} ${t("(shared)")}`;
  return null;
}


/** Storage bucket for asset photos/documents (private, see the Phase 3 migration). */
export const ASSET_FILES_BUCKET = "asset-files";

/**
 * Photos: allowed file types and maximum size. 4 MB because Vercel accepts at most
 * 4.5 MB per request (photo + the other form fields). The bucket allows 5 MB.
 */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_MAX_BYTES = 4 * 1024 * 1024;

/** Number of assets per page in the list. */
export const PAGE_SIZE = 20;

/* ------------------------------------------------------------------ */
/* Sections: every category belongs to one (see the migration          */
/* 20261207110000_sections_brands_employees.sql). The menu shows one   */
/* list per section, at /assets/section/<slug>.                        */
/*                                                                     */
/* SECTIONS is the ONE place that describes a section: its name, URL,  */
/* icon, colours, description and the example texts of the asset      */
/* form. The sidebar, Asset menu, Brands page, landing page and asset  */
/* form all read from it. (Adding a section also needs a migration     */
/* that adds the value to the asset_section enum.)                     */
/* ------------------------------------------------------------------ */
export type AssetSection = Enums<"asset_section">;

/** Example texts (placeholders) for the asset form's Name, Serial number and Supplier. */
type FormHints = { name: string; serial: string; supplier: string };

export type SectionInfo = {
  value: AssetSection;
  /** Part of the URL: /assets/section/<slug> */
  slug: string;
  label: string;
  icon: LucideIcon;
  description: string;
  /** Coloured icon square. Full Tailwind class names, so Tailwind finds them. */
  tile: string;
  /** Soft colour wash for the Asset menu card. */
  tint: string;
  hints: FormHints;
};

export const SECTIONS: SectionInfo[] = [
  {
    value: "it", slug: "it", label: "IT assets", icon: Laptop,
    description: "Laptops, desktops, monitors, network devices.",
    tile: "bg-sky-600 text-white dark:bg-sky-500", tint: "from-sky-500/15",
    hints: { name: "e.g. Dell Latitude 5440", serial: "e.g. 5CD1234XYZ", supplier: "e.g. ABC Computer Sdn Bhd" },
  },
  {
    value: "vehicle", slug: "vehicles", label: "Company vehicles", icon: Car,
    description: "Cars, vans and lorries, with plate and road tax.",
    tile: "bg-orange-600 text-white dark:bg-orange-500", tint: "from-orange-500/15",
    hints: { name: "e.g. Toyota Hilux 2.4 (WXY 1234)", serial: "e.g. chassis no. MR0FB8CD...", supplier: "e.g. UMW Toyota Motor" },
  },
  {
    value: "machinery", slug: "machinery", label: "Machinery", icon: Factory,
    description: "Generators, compressors and site equipment.",
    tile: "bg-amber-600 text-white dark:bg-amber-500", tint: "from-amber-500/15",
    hints: { name: "e.g. Diesel generator 50 kVA", serial: "e.g. GEN-2024-00871", supplier: "e.g. XYZ Engineering Sdn Bhd" },
  },
  {
    value: "furniture", slug: "furniture", label: "Furniture", icon: Armchair,
    description: "Desks, chairs, cabinets and meeting room sets.",
    tile: "bg-emerald-600 text-white dark:bg-emerald-500", tint: "from-emerald-500/15",
    hints: { name: "e.g. Office desk 1.5 m (oak)", serial: "Usually none", supplier: "e.g. Office Furniture Sdn Bhd" },
  },
  {
    value: "office_equipment", slug: "office-equipment", label: "Office equipment", icon: Printer,
    description: "Printers, copiers, projectors and phones.",
    tile: "bg-violet-600 text-white dark:bg-violet-500", tint: "from-violet-500/15",
    hints: { name: "e.g. Canon imageRUNNER 2630", serial: "e.g. XLM12345", supplier: "e.g. Office Solutions Sdn Bhd" },
  },
];

/** Asset form hints before a category (and so a section) is chosen. */
export const NO_SECTION_HINTS: FormHints = {
  name: "Choose a category first", serial: "Serial number", supplier: "Supplier name",
};

export const SECTION_LABELS = Object.fromEntries(SECTIONS.map((s) => [s.value, s.label])) as Record<AssetSection, string>;

/** "vehicle" -> everything about the vehicle section. */
export function sectionInfo(value: AssetSection): SectionInfo {
  return SECTIONS.find((s) => s.value === value)!;
}

/** "vehicles" -> the vehicle section, or undefined for an unknown slug. */
export function sectionBySlug(slug: string) {
  return SECTIONS.find((s) => s.slug === slug);
}

