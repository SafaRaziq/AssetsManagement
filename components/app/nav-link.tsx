"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/language-provider";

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

/**
 * Sidebar link that highlights itself when its page is open.
 * The sidebar is a dark panel in the company colour (.app-sidebar in
 * app/globals.css): links are white, the open page is a white "pill" with
 * text in the company colour, and hovering lights the row up a little.
 */
export function NavLink({
  href, icon: Icon, label, collapsed = false, exact = false, except = [], indent = false, badge = 0,
}: Props) {
  const pathname = usePathname();
  const t = useT();
  const active = (pathname === href || (!exact && pathname.startsWith(`${href}/`)))
    && !except.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  return (
    <Link
      href={href}
      title={collapsed ? (badge > 0 ? `${t(label)} (${badge})` : t(label)) : undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group/nav flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-white/80 transition-all duration-200",
        "hover:bg-white/12 hover:text-white",
        // The open page: white pill, company-coloured text, a soft shadow.
        active && "bg-white text-(--brand-on-light) shadow-md shadow-black/20 hover:bg-white hover:text-(--brand-on-light)",
        indent && !collapsed && "ml-5 py-1.5",
        collapsed && "justify-center px-0",
      )}
    >
      <span className="relative">
        {/* The icon nudges a little to the right on hover: a small sign that it can be clicked. */}
        <Icon className="size-4 shrink-0 transition-transform duration-200 group-hover/nav:translate-x-0.5" />
        {/* Minimized sidebar: a dot on the icon instead of the number. */}
        {badge > 0 && collapsed && <span className="absolute -top-1 -right-1 size-2 rounded-full bg-amber-400 ring-2 ring-white/80" />}
      </span>
      <span className={cn(collapsed && "sr-only")}>{t(label)}</span>
      {badge > 0 && (
        <span className={cn("ml-auto rounded-full bg-amber-400 px-1.5 text-xs font-semibold text-amber-950", collapsed && "sr-only")}>
          {badge}
        </span>
      )}
    </Link>
  );
}
