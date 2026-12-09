"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRightLeft, Armchair, Boxes, Building2, Car, ChevronRight, Cog, Contact, Factory, LayoutDashboard, LayoutGrid, Laptop, MapPin, Menu,
  Network, Package, Printer, Tags, UserCog, Users, Wrench, X,
} from "lucide-react";
import { NavLink } from "@/components/app/nav-link";
import { UserMenu } from "@/components/app/user-menu";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { SIDEBAR_COOKIE } from "@/lib/config";
import { cn } from "@/lib/utils";

type Props = {
  appName: string;
  /** Initial state from the cookie, so the first render already has the right width. */
  defaultCollapsed: boolean;
  canManageMembers: boolean;
  canManageMasterData: boolean;
  /** Managers, viewers and auditors see every asset; staff only their own ("My assets"). */
  canViewAllAssets: boolean;
  /** Only managers can relocate (the read-only roles don't get that menu item). */
  canManageAssets: boolean;
  /** Self sign-ups waiting for approval (only counted for Administrators). */
  pendingAccessRequests: number;
  organization: { id: string; name: string };
  user: { name: string; email: string; roleLabel: string };
  children: React.ReactNode;
};

/**
 * The frame around every logged-in page: sidebar on the left, top bar, content.
 *
 * The hamburger button (top left) does two different things:
 * - Desktop (md and wider): minimizes the sidebar to icons only, or expands it.
 *   The choice is saved in a cookie so it survives page reloads.
 * - Mobile: opens the sidebar as a drawer over the page; it closes again after
 *   you pick a page or tap outside it.
 */
export function AppShell({
  appName, defaultCollapsed, canManageMembers, canManageMasterData, canViewAllAssets, canManageAssets, pendingAccessRequests, organization, user, children,
}: Props) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);

  function toggleMenu() {
    // Mobile: the md breakpoint is 768px in Tailwind.
    if (window.matchMedia("(max-width: 767px)").matches) {
      setMobileOpen((open) => !open);
      return;
    }
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  // On mobile the drawer is always shown expanded.
  const showCollapsed = collapsed && !mobileOpen;

  const navItems = [
    { href: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
    // Staff only see their own assets.
    ...(canViewAllAssets ? [] : [{ href: "/assets", icon: Package, label: "My assets" }]),
  ];
  // One list per section (see SECTIONS in lib/assets.ts); "Relocate" sits under IT.
  const assetItems = canViewAllAssets
    ? [
        { href: "/assets/menu", icon: LayoutGrid, label: "Asset menu" },
        { href: "/assets", icon: Package, label: "All assets", exact: true },
        // Folders below IT assets keep it highlighted; Relocate has its own item.
        { href: "/assets/section/it", icon: Laptop, label: "IT assets", except: ["/assets/section/it/relocate"] },
        ...(canManageAssets
          ? [{ href: "/assets/section/it/relocate", icon: ArrowRightLeft, label: "Relocate", indent: true }]
          : []),
        { href: "/assets/section/vehicles", icon: Car, label: "Company vehicles" },
        { href: "/assets/section/machinery", icon: Factory, label: "Machinery" },
        { href: "/assets/section/furniture", icon: Armchair, label: "Furniture" },
        { href: "/assets/section/office-equipment", icon: Printer, label: "Office equipment" },
        { href: "/maintenance", icon: Wrench, label: "Maintenance" },
      ]
    : [];
  const masterDataItems = canManageMasterData
    ? [
        { href: "/master-data/departments", icon: Network, label: "Departments" },
        { href: "/master-data/locations", icon: MapPin, label: "Locations" },
        { href: "/master-data/categories", icon: Tags, label: "Categories" },
        { href: "/master-data/brands", icon: Cog, label: "Brands & models" },
        { href: "/master-data/employees", icon: Contact, label: "Employees" },
      ]
    : [];
  const settingsItems = [
    { href: "/settings/profile", icon: UserCog, label: "My profile" },
    { href: "/settings/organization", icon: Building2, label: "Company" },
    ...(canManageMembers ? [{ href: "/settings/members", icon: Users, label: "Users & members", badge: pendingAccessRequests }] : []),
  ];

  return (
    <div className="flex min-h-screen flex-1">
      {/* Dark backdrop behind the mobile drawer; tapping it closes the drawer. */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setMobileOpen(false)} aria-hidden />
      )}

      <aside
        className={cn(
          "flex shrink-0 flex-col gap-4 overflow-y-auto border-r bg-sidebar p-3 transition-[width,transform] duration-200",
          // Mobile: fixed drawer that slides in from the left.
          "fixed inset-y-0 left-0 z-50 w-64",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
          // Desktop: part of the page, either wide or icon-only.
          "md:sticky md:top-0 md:h-screen md:translate-x-0",
          showCollapsed ? "md:w-16" : "md:w-64",
        )}
      >
        <div className="flex h-10 items-center justify-between">
          <Link
            href="/dashboard"
            title={appName}
            className={cn("flex items-center gap-2 px-2 text-lg font-semibold", showCollapsed && "justify-center px-0 md:w-full")}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Boxes className="size-4" />
            </span>
            <span className={cn(showCollapsed && "md:sr-only")}>{appName}</span>
          </Link>
          <Button variant="ghost" size="icon" className="md:hidden" aria-label="Close menu" onClick={() => setMobileOpen(false)}>
            <X />
          </Button>
        </div>


        {/* Clicking any link closes the mobile drawer (clicks "bubble up" to <nav>). */}
        <nav className="grid gap-1" onClick={() => setMobileOpen(false)}>
          {navItems.map((item) => <NavLink key={item.href} {...item} collapsed={showCollapsed} />)}
          {assetItems.length > 0 && (
            <NavSection title="Assets" sidebarCollapsed={showCollapsed}>
              {assetItems.map((item) => <NavLink key={item.href} {...item} collapsed={showCollapsed} />)}
            </NavSection>
          )}
          {masterDataItems.length > 0 && (
            <NavSection title="Master data" sidebarCollapsed={showCollapsed}>
              {masterDataItems.map((item) => <NavLink key={item.href} {...item} collapsed={showCollapsed} />)}
            </NavSection>
          )}
          <NavSection title="Settings" sidebarCollapsed={showCollapsed}>
            {settingsItems.map((item) => <NavLink key={item.href} {...item} collapsed={showCollapsed} />)}
          </NavSection>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur md:px-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleMenu}
            aria-label={collapsed ? "Expand menu" : "Minimize menu"}
            title={collapsed ? "Expand menu" : "Minimize menu"}
          >
            <Menu className="size-5" />
          </Button>
          <span className="truncate text-sm font-medium text-muted-foreground">{organization.name}</span>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <UserMenu name={user.name} email={user.email} roleLabel={user.roleLabel} />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}

/**
 * A group of links with a clickable heading (e.g. "ASSETS ›").
 * Clicking the heading hides or shows the links below it; the chevron turns
 * to point down (open) or right (closed). Every group starts open.
 *
 * When the whole sidebar is minimized to icons there is no room for the heading,
 * so we show a thin line instead and always show the icons.
 */
function NavSection({
  title, sidebarCollapsed, children,
}: { title: string; sidebarCollapsed: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);

  if (sidebarCollapsed) {
    return (
      <>
        <hr className="my-2" />
        {children}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        // stopPropagation: the <nav> closes the mobile drawer on any click,
        // but opening/closing a group should keep the drawer open.
        onClick={(event) => { event.stopPropagation(); setOpen((value) => !value); }}
        aria-expanded={open}
        className="mt-4 flex items-center justify-between rounded-md px-3 py-1 text-xs font-semibold text-muted-foreground uppercase hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
      >
        {title}
        <ChevronRight className={cn("size-4 transition-transform duration-200", open && "rotate-90")} />
      </button>
      {open && children}
    </>
  );
}
