import { z } from "zod";

/**
 * Zod schemas for the master-data forms (Phase 2).
 * Forms send everything as text, so these helpers convert:
 *   ""     -> null   (optional fields left empty)
 *   "on"   -> true   (a ticked checkbox; an unticked one is not sent at all)
 */

/** Optional text: trimmed, empty becomes null. */
const optionalText = (max: number) =>
  z.string().trim().max(max, `Maximum ${max} characters`).transform((v) => v || null);

/** Optional short code like "FIN" or "LAP": upper-cased, empty becomes null. */
const optionalCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{0,20}$/, "Up to 20 letters, digits, - or _")
  .transform((v) => v || null);

/** Optional id from a <select>: "" means "none". */
const optionalId = z.union([z.literal("").transform(() => null), z.uuid()]);

/** Checkbox: present ("on") = true, missing = false. */
const checkbox = z.string().optional().transform((v) => v === "on");

/** Hidden "id" field: empty when creating, the row id when editing. */
// prefault (not default): the default "" still goes through the transform -> null.
const recordId = z.union([z.literal("").transform(() => null), z.uuid()]).prefault("");

const name = z.string().trim().min(1, "Enter a name").max(100, "Maximum 100 characters");

export const departmentSchema = z.object({
  id: recordId,
  name,
  code: optionalCode,
  headUserId: optionalId,
  isActive: checkbox,
});

export const locationSchema = z.object({
  id: recordId,
  name,
  parentId: optionalId,
  address: optionalText(500),
  isActive: checkbox,
});

export const categorySchema = z.object({
  id: recordId,
  name,
  code: optionalCode,
  description: optionalText(500),
  usefulLifeMonths: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .pipe(z.number().int("Whole months only").min(1, "At least 1").max(1200, "At most 1200").nullable()),
  isActive: checkbox,
});

export const FIELD_TYPES = ["text", "number", "date", "boolean", "select"] as const;
export const FIELD_TYPE_LABELS: Record<(typeof FIELD_TYPES)[number], string> = {
  text: "Text",
  number: "Number",
  date: "Date",
  boolean: "Yes / No",
  select: "Dropdown list",
};

/** "Plate Number (VIN)" -> "plate_number_vin" (the key used to store values). */
export function toFieldKey(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^(\d)/, "f_$1") // keys must start with a letter
    .slice(0, 50);
}

export const customFieldSchema = z
  .object({
    id: recordId,
    categoryId: z.uuid(),
    label: z.string().trim().min(1, "Enter a label").max(100, "Maximum 100 characters"),
    fieldType: z.enum(FIELD_TYPES),
    // One choice per line (only used for "Dropdown list" fields).
    options: z
      .string()
      .prefault("")
      .transform((v) => [...new Set(v.split("\n").map((o) => o.trim()).filter(Boolean))]),
    isRequired: checkbox,
    sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
    isActive: checkbox,
  })
  .refine((d) => d.fieldType !== "select" || d.options.length > 0, {
    message: "Enter at least one choice (one per line)",
    path: ["options"],
  })
  .refine((d) => toFieldKey(d.label) !== "", {
    message: "The label must contain at least one letter or digit",
    path: ["label"],
  });
