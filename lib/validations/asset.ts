import { z } from "zod";
import { EDITABLE_STATUSES, PHOTO_MAX_BYTES, PHOTO_TYPES } from "@/lib/assets";
import type { Json, Tables } from "@/lib/types";

/**
 * Validation for the asset form (Phase 3).
 * Forms send everything as text, so empty optional fields become null.
 */

const optionalText = (max: number) =>
  z.string().trim().max(max, `Maximum ${max} characters`).prefault("").transform((v) => v || null);

const optionalId = z.union([z.literal("").transform(() => null), z.uuid()]).prefault("");

/**
 * The "Held by" drop-down (components/assets/holder-select.tsx) sends ONE value:
 *   ""             -> nobody (a spare in the store)
 *   "emp:<uuid>"   -> a person (employee)
 *   "dept:<uuid>"  -> a whole department (shared printer, Wi-Fi, TV...)
 * It becomes { employeeId, departmentId }, at most one of them filled in.
 */
const holderField = z
  .union([
    z.literal(""),
    z.string().regex(/^(emp|dept):[0-9a-f-]{36}$/i, "Choose a holder from the list"),
  ])
  .prefault("")
  .transform((v) => ({
    employeeId: v.startsWith("emp:") ? v.slice(4) : null,
    departmentId: v.startsWith("dept:") ? v.slice(5) : null,
  }));

/** "" -> null, "2027-03-01" stays as text (the database column is a DATE). */
const optionalDate = z
  .union([z.literal("").transform(() => null), z.iso.date("Enter a valid date")])
  .prefault("");

export const assetSchema = z
  .object({
    // Empty when creating, the asset id when editing.
    id: optionalId,
    name: z.string().trim().min(1, "Enter a name").max(200, "Maximum 200 characters"),
    categoryId: z.uuid("Choose a category"),
    departmentId: optionalId,
    locationId: optionalId,
    // Missing when the status can't be changed in the form (e.g. "In use").
    status: z.enum(EDITABLE_STATUSES).optional(),
    serialNumber: optionalText(100),
    oldTag: optionalText(100),
    brandId: optionalId,
    modelId: optionalId,
    // Only on "New asset": hand it to a person or a department straight away (optional).
    assignHolder: holderField,
    assignedAt: optionalDate,
    purchaseDate: optionalDate,
    purchaseCost: z
      .string()
      .trim()
      .prefault("")
      .transform((v) => (v === "" ? null : Number(v.replace(/,/g, ""))))
      .pipe(z.number("Enter a number").min(0, "Cannot be negative").max(999_999_999_999, "Too large").nullable()),
    supplier: optionalText(200),
    warrantyExpiry: optionalDate,
    notes: optionalText(2000),
    removePhoto: z.string().optional().transform((v) => v === "on"),
    // "Open for asset requests" tick (a checkbox sends "on" only when ticked).
    requestable: z.string().optional().transform((v) => v === "on"),
  })
  .refine((d) => !d.modelId || d.brandId, { message: "Choose the brand first", path: ["modelId"] })
  .refine((d) => !d.purchaseDate || !d.warrantyExpiry || d.warrantyExpiry >= d.purchaseDate, {
    message: "Warranty cannot end before the purchase date",
    path: ["warrantyExpiry"],
  });

/** Checks an uploaded photo. Returns an error message, or null when it's fine. */
export function checkPhoto(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return "The photo must be a JPG, PNG or WebP image.";
  if (file.size > PHOTO_MAX_BYTES) return "The photo must be 4 MB or smaller.";
  return null;
}

type FieldDefinition = Pick<
  Tables<"custom_field_definitions">,
  "field_key" | "label" | "field_type" | "options" | "is_required"
>;

/**
 * Custom fields: the form sends one input per field of the chosen category,
 * named "cf_<field_key>". This checks each value against its definition
 * (type, required, allowed choices) and builds the JSON object that is saved
 * in assets.custom_fields, e.g. {"plate_number": "WXY 1234", "seats": 5}.
 */
export function parseCustomFields(definitions: FieldDefinition[], values: Record<string, string>) {
  const result: Record<string, Json> = {};
  const errors: Record<string, string[]> = {};

  for (const def of definitions) {
    const input = `cf_${def.field_key}`;
    const raw = (values[input] ?? "").trim();

    if (def.field_type === "boolean") {
      result[def.field_key] = raw === "on"; // a ticked checkbox sends "on"
      continue;
    }
    if (raw === "") {
      if (def.is_required) errors[input] = [`${def.label} is required`];
      continue; // optional and empty: nothing is stored
    }

    switch (def.field_type) {
      case "number": {
        const n = Number(raw);
        if (!Number.isFinite(n)) errors[input] = ["Enter a number"];
        else result[def.field_key] = n;
        break;
      }
      case "date":
        if (!z.iso.date().safeParse(raw).success) errors[input] = ["Enter a valid date"];
        else result[def.field_key] = raw;
        break;
      case "select": {
        const choices = Array.isArray(def.options) ? def.options.map(String) : [];
        if (!choices.includes(raw)) errors[input] = ["Choose one of the options"];
        else result[def.field_key] = raw;
        break;
      }
      default: // text
        if (raw.length > 500) errors[input] = ["Maximum 500 characters"];
        else result[def.field_key] = raw;
    }
  }

  return { customFields: result, errors };
}

/** Relocate form: who gets the asset and where it goes. "" = nobody / no location. */
export const relocateSchema = z.object({
  assetId: z.uuid("Choose an asset"),
  toHolder: holderField,
  toLocationId: optionalId,
  movedAt: z.iso.date("Enter a valid date"),
  reason: optionalText(500),
});
