import { z } from "zod";
import { MAINTENANCE_STATUSES, MAINTENANCE_TYPES, addDays, todayIso } from "@/lib/maintenance";

/**
 * Validation for the maintenance form (Phase 5).
 * The same rules are also in the database (CHECK constraints), so even a
 * request that skips this form cannot save a wrong record.
 */

const optionalText = (max: number) =>
  z.string().trim().max(max, `Maximum ${max} characters`).prefault("").transform((v) => v || null);

/** "" -> null, "2027-03-01" stays as text (the database column is a DATE). */
const optionalDate = z
  .union([z.literal("").transform(() => null), z.iso.date("Enter a valid date")])
  .prefault("");

export const maintenanceSchema = z
  .object({
    // Empty when creating, the record id when editing.
    id: z.union([z.literal("").transform(() => null), z.uuid()]).prefault(""),
    assetId: z.uuid("Choose an asset"),
    type: z.enum(MAINTENANCE_TYPES, "Choose a type"),
    status: z.enum(MAINTENANCE_STATUSES, "Choose a status"),
    title: z.string().trim().min(1, "Describe the job in a few words").max(200, "Maximum 200 characters"),
    description: optionalText(2000),
    vendor: optionalText(200),
    cost: z
      .string()
      .trim()
      .prefault("")
      .transform((v) => (v === "" ? null : Number(v.replace(/,/g, ""))))
      .pipe(z.number("Enter a number").min(0, "Cannot be negative").max(999_999_999_999, "Too large").nullable()),
    scheduledDate: optionalDate,
    startedOn: optionalDate,
    completedOn: optionalDate,
    nextDueDate: optionalDate,
  })
  .refine((d) => d.type !== "scheduled" || d.scheduledDate, {
    message: "A scheduled service needs a planned date", path: ["scheduledDate"],
  })
  .refine((d) => d.status !== "completed" || d.completedOn, {
    message: "Enter the day the job was finished", path: ["completedOn"],
  })
  .refine((d) => !d.completedOn || !d.startedOn || d.completedOn >= d.startedOn, {
    message: "Cannot finish before it started", path: ["completedOn"],
  })
  // Work that started or finished cannot be in the future. One day of tolerance,
  // because the server (UTC) may still be on "yesterday" in Malaysian time.
  .refine((d) => !d.startedOn || d.startedOn <= addDays(todayIso(), 1), {
    message: "Cannot be in the future", path: ["startedOn"],
  })
  .refine((d) => !d.completedOn || d.completedOn <= addDays(todayIso(), 1), {
    message: "Cannot be in the future", path: ["completedOn"],
  });
