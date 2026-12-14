import { z } from "zod";

/** "Send message" form (Administrators). Same limits as send_message() in the database. */
export const messageSchema = z.object({
  // "all", "role:staff", "user:<uuid>"
  to: z.string().regex(/^(all|role:[a-z_]+|user:[0-9a-f-]{36})$/, "Choose who gets the message"),
  title: z.string().trim().min(1, "Write a subject").max(120, "Max 120 characters"),
  body: z.string().trim().min(1, "Write a message").max(2000, "Max 2000 characters"),
});
