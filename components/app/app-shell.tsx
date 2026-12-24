"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import {
  ChevronRight, FileBarChart, HandHelping, LayoutDashboard, LayoutGrid, Menu,
  Package, Recycle, ShieldCheck, UserCog, Users, Wrench, X, ArrowUpCircle,
} from "lucide-react";
import { NavLink } from "@/components/app/nav-link";
import { BrandMark } from "@/components/brand/brand-mark";
import { FractalGlass } from "@/components/brand/fractal-glass";
import { MasterDataMenu } from "@/components/app/master-data-menu";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { UserMenu } from "@/components/app/user-menu";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { SECTIONS } from "@/lib/assets";
import { brandStyle } from "@/lib/brand-color";
import { SIDEBAR_COOKIE } from "@/lib/config";
import type { NotificationItem } from "@/lib/notifications";
import { cn } from "@/lib/utils";

type Props = {
  appName: string;
  /** Initial state from the cookie, so the first render already has the right width. */
  defaultCollapsed: boolean;
  canManageMembers: boolean;
  /** Audit log link under Settings (Administrators + Auditors). */
  canViewAuditLog: boolean;
  canManageMasterData: boolean;
  /** Company settings link in the profile menu (Administrators + ICT Officers). */
  canViewCompanySettings: boolean;
  /** Managers, viewers and auditors see every asset; staff only their own ("My assets"). */
  canViewAllAssets: boolean;
  /** Disposal requests waiting for this user (to approve, or to complete). */
  disposalsWaiting: number;
  /** Asset requests waiting for a decision (Administrators / ICT Officers; 0 for others). */
  assetRequestsWaiting: number;
  /** Replacement / upgrade requests to approve or complete (Administrators / ICT Officers; 0 for others). */
  itemRequestsWaiting: number;
  /** "Forgot password?" requests waiting for a new password (Administrators; 0 for others). */
  membersWaiting: number;
  /** The bell in the top bar: newest notifications + how many are unread. */
  notifications: { latest: NotificationItem[]; unread: number };
  organization: { id: string; name: string };
  /** Company colour from Company settings: buttons, links and the faint glass background. */
  brandColor: string;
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
  appName, defaultCollapsed, canManageMembers, canViewAuditLog, canManageMasterData, canViewCompanySettings, canViewAllAssets, disposalsWaiting, assetRequestsWaiting, itemRequestsWaiting, membersWaiting, notifications, organization, brandColor, user, children,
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

  const t = useT();
  // On mobile the drawer is always shown expanded.
  const showCollapsed = collapsed && !mobileOpen;

  const navItems = [
    { href: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
    // Everyone else sees "All assets" right under Dashboard; staff only see their own assets.
    canViewAllAssets
      ? { href: "/assets", icon: Package, label: "All assets", exact: true }
      : { href: "/assets", icon: Package, label: "My assets" },
    // Everyone may ask for an asset; the number = requests waiting for a decision.
    { href: "/asset-requests", icon: HandHelping, label: "Asset requests", badge: assetRequestsWaiting },
    // Replacement parts and upgrades for an asset someone uses (forms ARIF / AURF).
    { href: "/item-requests", icon: ArrowUpCircle, label: "Replacement & upgrade", badge: itemRequestsWaiting },
    // Reports with Excel / CSV export (not for Staff).
    ...(canViewAllAssets ? [{ href: "/reports", icon: FileBarChart, label: "Reports" }] : []),
  ];
  // One link per section, built from SECTIONS (lib/assets.ts).
  // Relocate is NOT in the sidebar (to keep it short): it is opened from the
  // Relocate buttons on a section page, the asset list and the asset detail page.
  const assetItems = canViewAllAssets
    ? [
        { href: "/assets/menu", icon: LayoutGrid, label: "Asset menu" },
        ...SECTIONS.map((section) => ({ href: `/assets/section/${section.slug}`, icon: section.icon, label: section.label })),
        { href: "/maintenance", icon: Wrench, label: "Maintenance" },
        { href: "/disposals", icon: Recycle, label: "Disposals", badge: disposalsWaiting },
      ]
    : [];
  // Master data is NOT in the sidebar: it is the "Master data" drop-down in the top bar.
  // Company settings is NOT here: it is in the profile menu (top right).
  const settingsItems = [
    { href: "/settings/profile", icon: UserCog, label: "My profile" },
    // The number = "Forgot password?" requests waiting for a new password.
    ...(canManageMembers ? [{ href: "/settings/members", icon: Users, label: "Users & members", badge: membersWaiting }] : []),
    ...(canViewAuditLog ? [{ href: "/settings/audit-log", icon: ShieldCheck, label: "Audit log" }] : []),
  ];

  return (
    // brand-scope + brandStyle: the company colour for everything inside (app/globals.css).
    <div style={brandStyle(brandColor)} className="brand-scope relative isolate flex min-h-screen flex-1">
      {/* The same glass as the login page, but quiet: faint and still. */}
      <FractalGlass fixed quiet />
      {/* Dark backdrop behind the mobile drawer; tapping it closes the drawer. */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setMobileOpen(false)} aria-hidden />
      )}

      <aside
        className={cn(
          // app-sidebar: solid panel in a deep shade of the company colour, white text (app/globals.css).
          "app-sidebar flex shrink-0 flex-col gap-4 overflow-y-auto p-3 transition-[width,transform] duration-200 print:hidden",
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
            <BrandMark className="bg-white text-(--brand-on-light) shadow-md shadow-black/20" />
            {/* "Nexus | Asset Management" is shown as two lines: name, then a smaller subtitle. */}
            <span className={cn("leading-tight", showCollapsed && "md:sr-only")}>
              {appName.split(" | ")[0]}
              {appName.includes(" | ") && (
                <span className="block text-xs font-normal text-white/65">{appName.split(" | ").slice(1).join(" | ")}</span>
              )}
            </span>
          </Link>
          <Button variant="ghost" size="icon" className="text-white hover:bg-white/12 hover:text-white md:hidden" aria-label="Close menu" onClick={() => setMobileOpen(false)}>
            <X />
          </Button>
        </div>


        {/* Clicking any link closes the mobile drawer (clicks "bubble up" to <nav>). */}
        <nav className="grid gap-1" onClick={() => setMobileOpen(false)}>
          {navItems.map((item) => <NavLink key={item.href} {...item} collapsed={showCollapsed} />)}
          {assetItems.length > 0 && (
            <NavSection title="Assets" hrefs={assetItems.map((item) => item.href)} sidebarCollapsed={showCollapsed}>
              {assetItems.map((item) => <NavLink key={item.href} {...item} collapsed={showCollapsed} />)}
            </NavSection>
          )}
          <NavSection title="Settings" hrefs={settingsItems.map((item) => item.href)} sidebarCollapsed={showCollapsed}>
            {settingsItems.map((item) => <NavLink key={item.href} {...item} collapsed={showCollapsed} />)}
          </NavSection>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/60 px-3 backdrop-blur-xl md:px-4 print:hidden">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleMenu}
            aria-label={collapsed ? "Expand menu" : "Minimize menu"}
            title={t(collapsed ? "Expand menu" : "Minimize menu")}
          >
            <Menu className="size-5" />
          </Button>
          <span className="truncate text-sm font-medium text-muted-foreground">{organization.name}</span>
          <div className="ml-auto flex items-center gap-1">
            {canManageMasterData && <MasterDataMenu />}
            <NotificationBell latest={notifications.latest} unread={notifications.unread} />
            {/* English <-> Malay (lib/i18n). */}
            <LanguageToggle />
            <ThemeToggle />
            <UserMenu name={user.name} email={user.email} roleLabel={t(user.roleLabel)} showCompanySettings={canViewCompanySettings} />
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
 * to point down (open) or right (closed). Groups start CLOSED to keep the
 * sidebar short; only the group of the page you are on starts open, so you
 * can still see where you are.
 *
 * When the whole sidebar is minimized to icons there is no room for the heading,
 * so we show a thin line instead and always show the icons.
 */
function NavSection({
  title, hrefs, sidebarCollapsed, children,
}: { title: string; hrefs: string[]; sidebarCollapsed: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  // Open at the start only if the current page is one of this group's links (or a page below one).
  const t = useT();
  const [open, setOpen] = useState(() => hrefs.some((href) => pathname === href || pathname.startsWith(`${href}/`)));

  if (sidebarCollapsed) {
    return (
      <>
        <hr className="my-2 border-white/15" />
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
        className="mt-4 flex items-center justify-between rounded-md px-3 py-1 text-xs font-semibold tracking-wider text-white/60 uppercase transition-colors hover:bg-white/10 hover:text-white"
      >
        {t(title)}
        <ChevronRight className={cn("size-4 transition-transform duration-200", open && "rotate-90")} />
      </button>
      {/* The links slide open / closed: the row height animates from 0 to its full size.
          inert = closed links can't be reached with the Tab key. */}
      <div className={cn("grid transition-[grid-template-rows,opacity] duration-300 ease-out",
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")} inert={!open}>
        <div className="grid gap-1 overflow-hidden">{children}</div>
      </div>
    </>
  );
}
