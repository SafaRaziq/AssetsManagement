"use client";

import { useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { selectClass } from "@/components/master-data/fields";
import { useT } from "@/components/i18n/language-provider";
import { Label } from "@/components/ui/label";
import { STATUS_LABELS, ASSET_STATUSES, SECTIONS } from "@/lib/assets";
import { EXPIRY_WINDOWS, type FilterName, type ReportFilters } from "@/lib/reports";

type Option = { id: string; name: string };
type Props = {
  /** Which filters this report has (from REPORTS in lib/reports.ts). */
  names: FilterName[];
  values: ReportFilters;
  categories: (Option & { section: string })[];
  departments: Option[];
  locations: Option[];
  years: string[];
  /** Years that have purchases, newest first (for "New in year"). */
  purchaseYears: string[];
};

/**
 * The filter bar above a report. Choosing a value puts the filters in the URL
 * (?section=it&year=2026) and the server builds the report again. That way a
 * filtered report can be bookmarked or shared, and the Export buttons simply
 * reuse the same URL parameters. Without JavaScript it is a normal GET form.
 */
export function ReportFilterBar({ names, values, categories, departments, locations, years, purchaseYears }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();

  /** Read the form, leave out the "all" (empty) choices, and open the new URL. */
  function submit(changed: FilterName) {
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(form.current!)) {
      // A category belongs to one section: a new section starts with "all categories".
      if (changed === "section" && key === "category") continue;
      if (value) query.set(key, String(value));
    }
    router.push(query.size ? `${pathname}?${query}` : pathname);
  }
  // Only the categories of the chosen section.
  const shownCategories = categories.filter((c) => !values.section || c.section === values.section);

  const field = (name: FilterName, label: string, options: { value: string; label: string }[], all?: string) => (
    <div className="grid gap-1.5" key={name}>
      <Label htmlFor={`r-${name}`} className="text-xs text-muted-foreground">{t(label)}</Label>
      {/* key: see components/master-data/fields.tsx (selects keep their value after navigation) */}
      <select key={values[name]} id={`r-${name}`} name={name} defaultValue={values[name]} onChange={() => submit(name)}
        className={`${selectClass} min-w-40`}>
        {all && <option value="">{t(all)}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
      </select>
    </div>
  );

  return (
    <form ref={form} className="flex flex-wrap items-end gap-3 print:hidden">
      {names.includes("section") && field("section", "Section", SECTIONS.map((s) => ({ value: s.value, label: s.label })), "All sections")}
      {names.includes("category") && field("category", "Category", shownCategories.map((c) => ({ value: c.id, label: c.name })), "All categories")}
      {names.includes("department") && field("department", "Department", departments.map((d) => ({ value: d.id, label: d.name })), "All departments")}
      {names.includes("location") && field("location", "Location", locations.map((l) => ({ value: l.id, label: l.name })), "All locations")}
      {names.includes("status") && field("status", "Status",
        ASSET_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })), "All except disposed")}
      {names.includes("bought") && field("bought", "New in year (bought)",
        purchaseYears.map((y) => ({ value: y, label: y })), "All years")}
      {names.includes("year") && field("year", "Year", years.map((y) => ({ value: y, label: y })))}
      {names.includes("days") && field("days", "Look ahead",
        EXPIRY_WINDOWS.map((d) => ({ value: d, label: t("Expired + next {n} days", { n: d }) })))}
      {/* Works without JavaScript too. */}
      <noscript><button type="submit" className="h-9 rounded-md border px-3 text-sm">{t("Apply")}</button></noscript>
    </form>
  );
}
