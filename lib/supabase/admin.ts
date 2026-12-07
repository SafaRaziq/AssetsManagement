import "server-only"; // build error if a Client Component ever imports this file
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Supabase client with the SECRET key. It BYPASSES Row Level Security and can
 * manage login accounts (create users, set passwords).
 *
 * Rules for using it:
 * - Only in Server Actions, never in the browser.
 * - Always check the caller's permission in code BEFORE using it, because the
 *   database will not stop it (see app/(app)/settings/members/actions.ts).
 * - Use it only for what the normal client cannot do; everything else goes
 *   through createClient() in ./server.ts so RLS stays the guard.
 */
export function createAdminClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) throw new Error("SUPABASE_SECRET_KEY is missing in .env.local");

  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
