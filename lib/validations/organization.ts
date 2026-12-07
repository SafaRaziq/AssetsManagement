import { z } from "zod";

export const CURRENCIES = ["MYR", "SGD", "IDR", "THB", "PHP", "BND", "USD", "EUR", "GBP", "AUD"] as const;

export const organizationSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Choose a currency"),
  assetTagPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,10}$/, "1–10 letters or digits, e.g. AST"),
});
