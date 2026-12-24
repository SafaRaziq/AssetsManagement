"use client";

import { CalendarDays, X } from "lucide-react";
import { useDashboardGo } from "@/components/dashboard/dashboard-nav";
import { selectClass } from "@/components/master-data/fields";
import { Label } from "@/components/ui/label";
import { SECTIONS } from "@/lib/assets";
import { dashboardHref, type DashboardFilterValues } from "@/lib/dashboard";
import { MONTH_NAMES } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/language-provider";

type Props = {
  values: DashboardFilterValues;
  /** Years that have purchases, newest first. */
  years: string[];
  /** Assets bought in each month of the chosen year (12 numbers; zeros when no year is chosen). */
  monthCounts: number[];
  /** This year and month in the company time zone, for the "This month" button. */
  today: { year: string; month: string };
  categories: { id: string; name: string; section: string }[];
};

/**
 * Filter bar at the top of the dashboard: section (pills), purchase year and
 * month, and category. A choice changes the URL and the server page counts
 * again, so a filtered dashboard can be bookmarked (same idea as the report
 * filters). go() (components/dashboard/dashboard-nav.tsx) shows "Updating…"
 * while the server counts.
 */
export function DashboardFilters({ values, years, monthCounts, today, categories }: Props) {
  const go = useDashboardGo();
  const t = useT();

  /** Open the dashboard with new filter values. */
  function change(next: Partial<DashboardFilterValues>) {
    const merged = { ...values, ...next };
    // A category belongs to one section: a new section starts with "all categories".
    if (next.section !== undefined) merged.category = "";
    // Another year: start with the whole year (March 2024 is not March 2025).
    if (next.year !== undefined && next.month === undefined) merged.month = "";
    go(dashboardHref(merged));
  }

  const shownCategories = categories.filter((c) => !values.section || c.section === values.section);
  const filtered = Boolean(values.year || values.section || values.category);
  const isThisMonth = values.year === today.year && values.month === today.month;
  // The chosen year must be in the list, even when nothing was bought in it (e.g. "This month").
  const yearOptions = values.year && !years.includes(values.year) ? [values.year, ...years] : years;

  const pill = (active: boolean) => cn(
    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
    active ? "border-primary bg-primary text-primary-foreground" : "bg-background/60 hover:bg-accent",
  );

  return (
    <div className="grid gap-3">
      {/* Asset items: one pill per section of the Asset menu. */}
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("Section")}>
        <button type="button" className={pill(!values.section)} onClick={() => change({ section: "" })}>{t("All assets")}</button>
        {SECTIONS.map((s) => (
          <button key={s.value} type="button" className={pill(values.section === s.value)}
            onClick={() => change({ section: s.value })} aria-pressed={values.section === s.value}>
            <s.icon className="size-3.5" /> {t(s.label)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="d-year" className="text-xs text-muted-foreground">{t("Bought in year")}</Label>
          {/* key: selects keep their value after navigation otherwise (see master-data/fields.tsx) */}
          <select key={values.year} id="d-year" defaultValue={values.year} className={`${selectClass} min-w-32`}
            onChange={(e) => change({ year: e.target.value })}>
            <option value="">{t("All years")}</option>
            {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="d-month" className="text-xs text-muted-foreground">{t("Month")}</Label>
          {/* Only with a year. Each month shows how many assets were bought in it. */}
          <select key={`${values.year}-${values.month}`} id="d-month" defaultValue={values.month}
            disabled={!values.year} title={values.year ? undefined : t("Choose a year first")}
            className={`${selectClass} min-w-40 disabled:cursor-not-allowed disabled:opacity-60`}
            onChange={(e) => change({ month: e.target.value })}>
            <option value="">{values.year ? t("All months") : t("Choose a year first")}</option>
            {values.year && MONTH_NAMES.map((name, i) => (
              <option key={name} value={String(i + 1)}>
                {t(name)}{monthCounts[i] ? ` (${monthCounts[i]})` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="d-category" className="text-xs text-muted-foreground">{t("Category")}</Label>
          <select key={`${values.section}-${values.category}`} id="d-category" defaultValue={values.category}
            className={`${selectClass} min-w-44`} onChange={(e) => change({ category: e.target.value })}>
            <option value="">{t("All categories")}</option>
            {shownCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <button type="button" className={cn(pill(isThisMonth), "h-9")} aria-pressed={isThisMonth}
          onClick={() => change(isThisMonth ? { year: "", month: "" } : { year: today.year, month: today.month })}>
          <CalendarDays className="size-4" /> {t("This month")}
        </button>
        {filtered && (
          <a href="/dashboard" onClick={(e) => { e.preventDefault(); go("/dashboard"); }}
            className="inline-flex h-9 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground">
            <X className="size-4" /> {t("Clear filters")}
          </a>
        )}
      </div>
    </div>
  );
}
