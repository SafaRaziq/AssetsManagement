import { z } from "zod";

/** Rules shared by every "new password" field in the app. */
export const newPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password is too long");

export const fullNameSchema = z.string().trim().min(2, "Enter a name (at least 2 characters)").max(100);

/** "My profile" form: change your display name. */
export const profileSchema = z.object({
  fullName: fullNameSchema,
});

/** "Change password" form: current password + new password typed twice. */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "The two passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    message: "The new password must be different from the current one",
    path: ["newPassword"],
  });
