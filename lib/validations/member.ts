import { z } from "zod";
import { fullNameSchema, newPasswordSchema } from "./profile";

export const roleSchema = z.enum(["admin", "asset_manager", "staff", "viewer", "auditor"]);

export const inviteSchema = z.object({
  email: z.email("Enter a valid e-mail address").trim().toLowerCase(),
  role: roleSchema,
});

export const updateMemberSchema = z.object({
  memberId: z.uuid(),
  role: roleSchema.optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

const jobTitleSchema = z.string().trim().max(100, "Job title is too long");

/** Admin "Add user" form: creates a login account directly, with a first password. */
export const addUserSchema = z.object({
  fullName: fullNameSchema,
  email: z.email("Enter a valid e-mail address").trim().toLowerCase(),
  role: roleSchema,
  jobTitle: jobTitleSchema,
  password: newPasswordSchema,
});

/** Admin "Edit user" dialog. An empty newPassword means "keep the current password". */
export const editMemberSchema = z.object({
  memberId: z.uuid(),
  fullName: fullNameSchema,
  jobTitle: jobTitleSchema,
  newPassword: z.union([z.literal(""), newPasswordSchema]),
});

/** Administrator sets a new password for someone who asked on "Forgot password?". */
export const resetPasswordSchema = z.object({
  userId: z.uuid(),
  newPassword: newPasswordSchema, // the 4 rules of lib/password-rules.ts
});
