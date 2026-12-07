import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import type { OrgRole } from "@/lib/types";

/** Cookie that remembers which organization the user is working in. */
export const CURRENT_ORG_COOKIE = "current_org_id";

export type Membership = {
  role: OrgRole;
  organization: {
    id: string;
    name: string;
    slug: string;
    currency: string;
    asset_tag_prefix: string;
  };
};

/** All organizations the current user is an active member of. */
export const getMemberships = cache(async (): Promise<Membership[]> => {
  const user = await requireUser();
  const supabase = await createClient();

  // RLS only returns rows the user is allowed to see.
  const { data, error } = await supabase
    .from("organization_members")
    .select("role, organization:organizations(id, name, slug, currency, asset_tag_prefix)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("created_at");

  if (error) throw error;
  return (data ?? []).filter((m): m is Membership => m.organization !== null);
});

/**
 * The organization the user is currently working in + their role there.
 * The cookie is only a preference: we always check it against the user's
 * real memberships, so a fake cookie value cannot give access to anything.
 */
export const getCurrentOrg = cache(async () => {
  const memberships = await getMemberships();
  if (memberships.length === 0) return null;

  const cookieStore = await cookies();
  const wanted = cookieStore.get(CURRENT_ORG_COOKIE)?.value;
  const current =
    memberships.find((m) => m.organization.id === wanted) ?? memberships[0];

  return {
    organization: current.organization,
    role: current.role,
    memberships,
  };
});

/** Use in pages inside the app. Sends users without an organization to onboarding. */
export async function requireOrg() {
  const current = await getCurrentOrg();
  if (!current) redirect("/onboarding");
  return current;
}

/** Remember the selected organization (only callable from Server Actions). */
export async function setCurrentOrgCookie(organizationId: string) {
  const cookieStore = await cookies();
  cookieStore.set(CURRENT_ORG_COOKIE, organizationId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
}
