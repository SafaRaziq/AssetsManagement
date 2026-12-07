"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMemberships, setCurrentOrgCookie } from "@/lib/org";

/** Switch the organization the user is working in (org switcher). */
export async function switchOrganization(formData: FormData) {
  const orgId = String(formData.get("organizationId") ?? "");
  const memberships = await getMemberships();
  // Only allow switching to an organization the user really belongs to.
  if (memberships.some((m) => m.organization.id === orgId)) {
    await setCurrentOrgCookie(orgId);
  }
  revalidatePath("/", "layout");
  redirect("/dashboard");
}
