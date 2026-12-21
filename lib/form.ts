import { z } from "zod";

/**
 * What every Server Action used by a form returns. The form component shows
 * `error` at the top, `fieldErrors` under each input and `success` as a note.
 */
export type FormState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Echo back what the user typed so the form keeps its values after an error. */
  values?: Record<string, string>;
  /** Id of the row that was just created (e.g. to link to its page). */
  createdId?: string;
} | undefined;

export function zodErrorState(error: z.ZodError, values?: Record<string, string>): FormState {
  return {
    error: "Please fix the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>,
    values,
  };
}

/** Turn FormData into a plain object of strings (for Zod and for echoing values). */
export function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  formData.forEach((value, key) => {
    if (typeof value === "string" && !key.startsWith("$ACTION")) out[key] = value;
  });
  return out;
}
