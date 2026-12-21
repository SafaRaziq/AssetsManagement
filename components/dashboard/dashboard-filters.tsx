"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { selectClass } from "@/components/master-data/fields";
import { Label } from "@/components/ui/label";
import { SECTIONS } from "@/lib/assets";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/language-provider";

/** The filters, as they are in the URL (?year=2025&section=it&category=<id>). Empty = all. */
export type DashboardFilterValues = { year: string; section: string; category: string };

type Props = {
  values: DashboardFilterValues;
  /** Years that have purchases, newest first. */
  years: string[];
  categories: { id: string; name: string; section: string }[];
};

/**
 * Filter bar at the top of the dashboard: purchase year, section (pills) and
 * category. A choice changes the URL and the server page counts again, so a
 * filtered dashboard can be bookmarked (same idea as the report filters).
 */
export function DashboardFilters({ values, years, categories }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const t = useT();

  /** Open the dashboard with new filter values; empty values are left out of the URL. */
  function go(next: Partial<DashboardFilterValues>) {
    const merged = { ...values, ...next };
    // A category belongs to one section: a new section starts with "all categories".
    if (next.section !== undefined) merged.category = "";
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(merged)) if (value) query.set(key, value);
    router.push(query.size ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  const shownCategories = categories.filter((c) => !values.section || c.section === values.section);
  const filtered = Boolean(values.year || values.section || values.category);

  const pill = (active: boolean) => cn(
    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
    active ? "border-primary bg-primary text-primary-foreground" : "bg-background/60 hover:bg-accent",
  );

  return (
    <div className="grid gap-3">
      {/* Asset items: one pill per section of the Asset menu. */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Section">
        <button type="button" className={pill(!values.section)} onClick={() => go({ section: "" })}>{t("All assets")}</button>
        {SECTIONS.map((s) => (
          <button key={s.value} type="button" className={pill(values.section === s.value)}
            onClick={() => go({ section: s.value })} aria-pressed={values.section === s.value}>
            <s.icon className="size-3.5" /> {t(s.label)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="d-year" className="text-xs text-muted-foreground">{t("Bought in year")}</Label>
          {/* key: selects keep their value after navigation otherwise (see master-data/fields.tsx) */}
          <select key={values.year} id="d-year" defaultValue={values.year} className={`${selectClass} min-w-36`}
            onChange={(e) => go({ year: e.target.value })}>
            <option value="">{t("All years")}</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="d-category" className="text-xs text-muted-foreground">{t("Category")}</Label>
          <select key={`${values.section}-${values.category}`} id="d-category" defaultValue={values.category}
            className={`${selectClass} min-w-44`} onChange={(e) => go({ category: e.target.value })}>
            <option value="">{t("All categories")}</option>
            {shownCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {filtered && (
          <Link href={pathname} scroll={false}
            className="inline-flex h-9 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground">
            <X className="size-4" /> {t("Clear filters")}
          </Link>
        )}
      </div>
    </div>
  );
}
