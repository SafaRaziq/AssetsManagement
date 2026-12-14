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

/** "Request a different role" (My profile). The owner role can never be asked for. */
export const roleRequestSchema = z.object({
  role: z.enum(["admin", "asset_manager", "staff", "viewer", "auditor"], "Choose a role"),
  reason: z.string().trim().max(500, "Max 500 characters").default(""),
});

/** "Register my staff record" (My profile, for logins without a staff record). */
export const selfEmployeeSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your full name").max(200),
  jobTitle: z.string().trim().min(1, "Enter your job title").max(100),
  departmentId: z.uuid("Choose your department"),
  locationId: z.uuid("Choose your location"),
  phone: z.string().trim().max(50, "Max 50 characters").default(""),
});
