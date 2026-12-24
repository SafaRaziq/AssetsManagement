import { z } from "zod";
import { newPasswordSchema } from "@/lib/validations/profile";

export const loginSchema = z.object({
  email: z.email("Enter a valid e-mail address").trim().toLowerCase(),
  password: z.string().min(1, "Enter your password"),
});

/** "Forgot password?" page: only the e-mail. */
export const forgotPasswordSchema = z.object({
  email: z.email("Enter a valid e-mail address").trim().toLowerCase(),
});

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(100),
  email: z.email("Enter a valid e-mail address").trim().toLowerCase(),
  password: newPasswordSchema, // the 4 rules of lib/password-rules.ts
});
