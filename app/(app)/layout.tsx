import Link from "next/link";
import { Boxes, Building2, LayoutDashboard, Users } from "lucide-react";
import { NavLink } from "@/components/app/nav-link";
import { OrgSwitcher } from "@/components/app/org-switcher";
import { UserMenu } from "@/components/app/user-menu";
import { requireUser } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";
import { requireOrg } from "@/lib/org";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

/**
 * Layout for every page inside the app (the "(app)" folder is a route group:
 * it groups pages without adding "/app" to the URL).
 * It guarantees a logged-in user AND a current organization.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const { organization, role, memberships } = await requireOrg();

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles").select("full_name, email").eq("id", user.id).single();

  const nav = (
    <>
      <NavLink href="/dashboard"><LayoutDashboard /> Dashboard</NavLink>
      <p className="mt-4 px-3 text-xs font-semibold uppercase text-muted-foreground">Settings</p>
      <NavLink href="/settings/organization"><Building2 /> Organization</NavLink>
      {can(role, "manageMembers") && <NavLink href="/settings/members"><Users /> Members</NavLink>}
    </>
  );

  return (
    <div className="flex min-h-screen flex-1">
      <aside className="hidden w-64 shrink-0 flex-col gap-4 border-r bg-muted/30 p-4 md:flex">
        <Link href="/dashboard" className="flex items-center gap-2 px-2 text-lg font-semibold">
          <Boxes className="size-5" /> {APP_NAME}
        </Link>
        <OrgSwitcher current={organization} memberships={memberships} />
        <nav className="grid gap-1">{nav}</nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-4 border-b px-4 md:px-6">
          <div className="md:hidden"><OrgSwitcher current={organization} memberships={memberships} /></div>
          <div className="hidden md:block" />
          <UserMenu
            name={profile?.full_name ?? ""}
            email={profile?.email ?? user.email ?? ""}
            roleLabel={ROLE_LABELS[role]}
          />
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b px-2 py-1 md:hidden">{nav}</nav>
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
