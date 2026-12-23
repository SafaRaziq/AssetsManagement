/**
 * The rules for a NEW password (sign-up, change password, admin "Add user").
 * ONE list, used in two places:
 *   - the browser shows it as a live checklist + strength bar (components/forms/password-guide.tsx)
 *   - the server checks it with Zod (newPasswordSchema in lib/validations/profile.ts)
 * so the checklist can never say "OK" for a password the server refuses.
 * Passwords that already exist are not affected (login only checks that one was typed).
 */

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72; // Supabase Auth (bcrypt) ignores anything past 72 characters

export const PASSWORD_RULES = [
  { label: "At least 8 characters", test: (pw: string) => pw.length >= PASSWORD_MIN },
  { label: "Includes a number", test: (pw: string) => /\d/.test(pw) },
  { label: "Includes a special character", test: (pw: string) => /[^A-Za-z0-9]/.test(pw) },
  { label: "Includes an uppercase letter", test: (pw: string) => /[A-Z]/.test(pw) },
] as const;

/** How many rules the password meets (0-4). */
export function passwordScore(pw: string): number {
  return PASSWORD_RULES.filter((rule) => rule.test(pw)).length;
}

/** The word shown next to the strength bar. */
export function strengthLabel(score: number): "Weak" | "Fair" | "Good" | "Strong" {
  if (score <= 1) return "Weak";
  if (score === 2) return "Fair";
  if (score === 3) return "Good";
  return "Strong";
}
