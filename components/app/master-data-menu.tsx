"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Cog, Contact, Database, MapPin, Network, Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/language-provider";

/** The master data pages, in menu order. Add a new master data page here. */
const MASTER_DATA_PAGES = [
  { href: "/master-data/departments", icon: Network, label: "Departments" },
  { href: "/master-data/locations", icon: MapPin, label: "Locations" },
  { href: "/master-data/categories", icon: Tags, label: "Categories" },
  { href: "/master-data/brands", icon: Cog, label: "Brands & models" },
  { href: "/master-data/employees", icon: Contact, label: "Employees" },
];

/**
 * "Master data ▾" button in the top bar (next to the dark mode toggle).
 * Clicking it opens a drop-down with the master data pages.
 * Only shown to roles that may manage master data (decided in AppShell).
 */
export function MasterDataMenu() {
  const pathname = usePathname();
  const t = useT();
  // Highlight the button while you are on one of the master data pages.
  const active = pathname.startsWith("/master-data");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className={cn("gap-1.5 px-2", active && "bg-accent text-accent-foreground")} title={t("Master data")}>
          <Database />
          {/* On phones only the icon is shown, to save space. */}
          <span className="hidden sm:inline">{t("Master data")}</span>
          <ChevronDown className="size-4 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="text-xs text-muted-foreground">{t("Master data")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {MASTER_DATA_PAGES.map(({ href, icon: Icon, label }) => (
          <DropdownMenuItem key={href} asChild>
            <Link href={href} className={cn(pathname.startsWith(href) && "font-medium text-primary")}>
              <Icon /> {t(label)}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
