import { z } from "zod";

export const roleSchema = z.enum(["owner", "admin", "asset_manager", "staff"]);

export const inviteSchema = z.object({
  email: z.email("Enter a valid e-mail address").trim().toLowerCase(),
  role: roleSchema,
});

export const updateMemberSchema = z.object({
  memberId: z.uuid(),
  role: roleSchema.optional(),
  status: z.enum(["active", "suspended"]).optional(),
});
