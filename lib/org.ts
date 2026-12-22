import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { normalizeBrandColor } from "@/lib/brand-color";
import type { OrgRole } from "@/lib/types";

/**
 * This system is installed for ONE company (the database allows only one
 * organization row). These helpers answer two questions:
 * - Is the company set up yet, and what is it called? (also for logged-out pages)
 * - Is the logged-in user an active member, and with which role?
 */

/** Company name, whether setup is done and the brand colour. Works without logging in (database function). */
export const getCompanyInfo = cache(async () => {
  const supabase = await createClient();
  let { data, error } = await supabase.rpc("get_company_info");
  // One retry: a short network hiccup should not show the default name and colour.
  if (error) ({ data, error } = await supabase.rpc("get_company_info"));
  const row = data?.[0];
  return {
    name: row?.name ?? null,
    isSetUp: row?.is_set_up ?? false,
    brandColor: normalizeBrandColor(row?.brand_color),
  };
});

/** The company + the current user's role in it, or null if they are not an active member. */
export const getCurrentOrg = cache(async () => {
  const user = await requireUser();
  const supabase = await createClient();

  // RLS only returns rows the user is allowed to see.
  const { data, error } = await supabase
    .from("organization_members")
    .select("role, organization:organizations(id, name, slug, currency, asset_tag_prefix, brand_color)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (error) throw error;
  if (!data?.organization) return null;
  return { organization: data.organization, role: data.role as OrgRole };
});

/**
 * Use in pages inside the app. Users who are not (or no longer) members go to
 * /setup, which either sets up the company (first user ever) or explains that
 * an administrator has to add them.
 */
export async function requireOrg() {
  const current = await getCurrentOrg();
  if (!current) redirect("/setup");
  return current;
}
