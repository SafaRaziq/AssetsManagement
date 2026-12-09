import { cookies } from "next/headers";
import { AppShell } from "@/components/app/app-shell";
import { requireUser } from "@/lib/auth";
import { APP_NAME, SIDEBAR_COOKIE } from "@/lib/config";
import { requireOrg } from "@/lib/org";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

/**
 * Layout for every page inside the app (the "(app)" folder is a route group:
 * it groups pages without adding "/app" to the URL).
 * It guarantees a logged-in user AND a current organization, loads the data the
 * frame needs, and hands it to <AppShell> (sidebar + top bar).
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const { organization, role } = await requireOrg();

  const supabase = await createClient();
  const canManageMembers = can(role, "manageMembers");
  const [{ data: profile }, { count: pendingAccessRequests }] = await Promise.all([
    supabase.from("profiles").select("full_name, email").eq("id", user.id).single(),
    // Number shown next to "Users & members". head: true = count only, no rows.
    canManageMembers
      ? supabase.from("access_requests").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
  ]);

  // Remembered sidebar state (set by the hamburger button).
  const cookieStore = await cookies();
  const collapsed = cookieStore.get(SIDEBAR_COOKIE)?.value === "true";

  return (
    <AppShell
      appName={APP_NAME}
      defaultCollapsed={collapsed}
      canManageMembers={canManageMembers}
      pendingAccessRequests={pendingAccessRequests ?? 0}
      canManageMasterData={can(role, "manageMasterData")}
      canViewAllAssets={can(role, "viewAllAssets")}
      canManageAssets={can(role, "manageAssets")}
      organization={organization}
      brandColor={organization.brand_color}
      user={{
        name: profile?.full_name ?? "",
        email: profile?.email ?? user.email ?? "",
        roleLabel: ROLE_LABELS[role],
      }}
    >
      {children}
    </AppShell>
  );
}
