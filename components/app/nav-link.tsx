"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  href: string;
  icon: LucideIcon;
  label: string;
  /** When the sidebar is minimized only the icon is shown (the label becomes a tooltip). */
  collapsed?: boolean;
  /** Only highlight on this exact URL (not on pages below it). */
  exact?: boolean;
  /** Pages below `href` that should NOT highlight this link (they have their own item). */
  except?: string[];
  /** Indent the link one level (a sub-item, e.g. "Relocate" under "IT assets"). */
  indent?: boolean;
  /** A small number after the label, e.g. pending access requests (hidden when 0). */
  badge?: number;
};

/** Sidebar link that highlights itself when its page is open. */
export function NavLink({
  href, icon: Icon, label, collapsed = false, exact = false, except = [], indent = false, badge = 0,
}: Props) {
  const pathname = usePathname();
  const active = (pathname === href || (!exact && pathname.startsWith(`${href}/`)))
    && !except.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  return (
    <Link
      href={href}
      title={collapsed ? (badge > 0 ? `${label} (${badge})` : label) : undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
        active && "bg-sidebar-accent text-sidebar-accent-foreground",
        indent && !collapsed && "ml-5 py-1.5",
        collapsed && "justify-center px-0",
      )}
    >
      <span className="relative">
        <Icon className={cn("size-4 shrink-0", active && "text-sidebar-primary")} />
        {/* Minimized sidebar: a dot on the icon instead of the number. */}
        {badge > 0 && collapsed && <span className="absolute -top-1 -right-1 size-2 rounded-full bg-primary" />}
      </span>
      <span className={cn(collapsed && "sr-only")}>{label}</span>
      {badge > 0 && (
        <span className={cn("ml-auto rounded-full bg-primary px-1.5 text-xs text-primary-foreground", collapsed && "sr-only")}>
          {badge}
        </span>
      )}
    </Link>
  );
}
