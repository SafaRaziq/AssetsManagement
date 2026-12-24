import { cookies } from "next/headers";
import { AppShell } from "@/components/app/app-shell";
import { requireUser } from "@/lib/auth";
import { APP_NAME, SIDEBAR_COOKIE } from "@/lib/config";
import { countUnread, loadNotifications } from "@/lib/notifications";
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
  // Disposal requests waiting for THIS user: Administrators approve pending
  // ones, ICT Officers complete approved ones. Others see no number.
  const disposalStatus = can(role, "approveDisposals") ? "pending" : can(role, "manageAssets") ? "approved" : null;
  const [{ data: profile }, { count: disposalsWaiting }, { count: assetRequestsWaiting }, { count: returnsWaiting }, { count: itemRequestsWaiting }, { count: membersWaiting }, latestNotifications, unreadNotifications] = await Promise.all([
    supabase.from("profiles").select("full_name, email").eq("id", user.id).single(),
    // Number shown next to "Disposals". head: true = count only, no rows.
    disposalStatus
      ? supabase.from("disposal_requests").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).eq("status", disposalStatus)
      : Promise.resolve({ count: 0 }),
    // Number next to "Asset requests": requests waiting for an Administrator / ICT Officer.
    can(role, "reviewAssetRequests")
      ? supabase.from("asset_requests").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
    // ... plus asset returns waiting to be confirmed (same people, same page).
    can(role, "reviewAssetRequests")
      ? supabase.from("asset_returns").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
    // Number next to "Replacement & upgrade": waiting for approval or approved (to complete).
    can(role, "reviewAssetRequests")
      ? supabase.from("item_requests").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).in("status", ["pending", "approved"])
      : Promise.resolve({ count: 0 }),
    // Number next to "Users & members": "Forgot password?" requests waiting (Administrators).
    canManageMembers
      ? supabase.from("password_reset_requests").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
    // The bell in the top bar: the 6 newest in the inbox + the unread number.
    loadNotifications(supabase, user.id, { limit: 6 }),
    countUnread(supabase, user.id),
  ]);

  // Remembered sidebar state (set by the hamburger button).
  const cookieStore = await cookies();
  const collapsed = cookieStore.get(SIDEBAR_COOKIE)?.value === "true";

  return (
    <AppShell
      appName={APP_NAME}
      defaultCollapsed={collapsed}
      canManageMembers={canManageMembers}
      canViewAuditLog={can(role, "viewAuditLog")}
      disposalsWaiting={disposalsWaiting ?? 0}
      assetRequestsWaiting={(assetRequestsWaiting ?? 0) + (returnsWaiting ?? 0)}
      itemRequestsWaiting={itemRequestsWaiting ?? 0}
      membersWaiting={membersWaiting ?? 0}
      notifications={{ latest: latestNotifications, unread: unreadNotifications }}
      canManageMasterData={can(role, "manageMasterData")}
      canViewCompanySettings={can(role, "viewCompanySettings")}
      canViewAllAssets={can(role, "viewAllAssets")}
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
