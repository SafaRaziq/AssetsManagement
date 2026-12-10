import { z } from "zod";
import { DISPOSAL_METHODS } from "@/lib/disposal";
import { addDays, todayIso } from "@/lib/maintenance";

/**
 * Validation for the three disposal forms (Phase 6). The database functions
 * check the same rules again (and the permissions), so this is only for
 * friendly messages next to the fields.
 */

const optionalText = (max: number) =>
  z.string().trim().max(max, `Maximum ${max} characters`).prefault("").transform((v) => v || null);

/** "" -> null, "1,250.50" -> 1250.5 */
const optionalMoney = z
  .string()
  .trim()
  .prefault("")
  .transform((v) => (v === "" ? null : Number(v.replace(/,/g, ""))))
  .pipe(z.number("Enter a number").min(0, "Cannot be negative").max(999_999_999_999, "Too large").nullable());

/** Step 1: ask to dispose of an asset. */
export const disposalRequestSchema = z.object({
  assetId: z.uuid("Choose an asset"),
  method: z.enum(DISPOSAL_METHODS, "Choose how it will be disposed of"),
  reason: z.string().trim().min(1, "Say why the asset should go").max(1000, "Maximum 1000 characters"),
  estimatedValue: optionalMoney,
});

/** Step 2: approve or reject (a reason is required to reject). */
export const disposalReviewSchema = z
  .object({
    requestId: z.uuid(),
    decision: z.enum(["approve", "reject"]),
    notes: optionalText(1000),
  })
  .refine((d) => d.decision === "approve" || d.notes, {
    message: "Say why the request is rejected", path: ["notes"],
  });

/** Step 3: the asset has really gone. */
export const disposalCompleteSchema = z.object({
  requestId: z.uuid(),
  // One day of tolerance: the server (UTC) may still be on "yesterday" in Malaysian time.
  disposedOn: z.iso.date("Enter a valid date")
    .refine((d) => d <= addDays(todayIso(), 1), "Cannot be in the future"),
  disposalValue: optionalMoney,
  notes: optionalText(1000),
});
