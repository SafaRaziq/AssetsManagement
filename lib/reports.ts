import {
  BarChart3, Building2, CalendarClock, ClipboardList, MapPin, Recycle, UserRound, Wrench, type LucideIcon,
} from "lucide-react";
import { ASSET_STATUSES, SECTIONS, type AssetSection, type AssetStatus } from "@/lib/assets";
import { isUuid } from "@/lib/utils";

/**
 * Reports (Phase 8): the list of reports, their filters, and the shape of a
 * report table. No secrets and no database code here, so pages and components
 * can use it; the data is built by lib/report-data.ts (server only).
 *
 * ONE definition is used three ways: the table on /reports/<slug>, the CSV file
 * and the Excel file (lib/report-export.ts). Add a column once, it appears in all three.
 */

/** How a column's values are shown and exported. */
export type ColumnType = "text" | "number" | "money" | "date";
export type ReportColumn = { label: string; type: ColumnType; /** Excel column width, in characters. */ width?: number };
/** Text, a number, a date as "2026-12-10", or empty. */
export type CellValue = string | number | null;

export type ReportTable = {
  columns: ReportColumn[];
  rows: CellValue[][];
  /** Optional last line with totals (same length as columns, null = empty cell). */
  totals?: CellValue[];
  /** Headline numbers above the table, already formatted ("RM 12,300.00"). */
  summary: { label: string; value: string }[];
};

/** Every filter a report can offer. Empty string = "all". */
export type ReportFilters = {
  section: AssetSection | "";
  category: string;
  department: string;
  location: string;
  status: AssetStatus | "";
  /** Maintenance and disposal reports: the year. */
  year: string;
  /** Asset reports: only assets BOUGHT (purchase date) in this year = the new assets of that year. "" = all years. */
  bought: string;
  /** Expiry report: look this many days ahead. */
  days: string;
};
export type FilterName = keyof ReportFilters;

export type ReportInfo = {
  slug: string;
  title: string;
  description: string;
  icon: LucideIcon;
  filters: FilterName[];
};

export const REPORTS: ReportInfo[] = [
  {
    slug: "register", title: "Asset register", icon: ClipboardList,
    description: "Every asset with its holder, place, purchase and book value. The full list for audits and stock-takes.",
    filters: ["section", "category", "department", "location", "status", "bought"],
  },
  {
    slug: "by-category", title: "Assets by category", icon: BarChart3,
    description: "How many assets of each category, their status, purchase cost and book value.",
    filters: ["section", "department", "location", "bought"],
  },
  {
    slug: "by-department", title: "Assets by department", icon: Building2,
    description: "What each department holds and what it is worth.",
    filters: ["section", "location", "bought"],
  },
  {
    slug: "by-location", title: "Assets by location", icon: MapPin,
    description: "What is in each floor and room. Handy for a stock-take walk.",
    filters: ["section", "department", "bought"],
  },
  {
    slug: "holders", title: "Assets per employee", icon: UserRound,
    description: "Who holds what. Use it when someone joins, moves or leaves (clearance).",
    filters: ["section", "department"],
  },
  {
    slug: "expiry", title: "Warranty & expiry alerts", icon: CalendarClock,
    description: "Warranties and other expiry dates (e.g. road tax) that have passed or are coming up.",
    filters: ["section", "days"],
  },
  {
    slug: "maintenance", title: "Maintenance costs", icon: Wrench,
    description: "Completed repairs and services of one year, with vendor and cost.",
    filters: ["section", "year"],
  },
  {
    slug: "disposals", title: "Disposals", icon: Recycle,
    description: "Assets that left the company in one year: book value, money received, gain or loss.",
    filters: ["section", "year"],
  },
];

export function reportBySlug(slug: string) {
  return REPORTS.find((r) => r.slug === slug);
}

/** The "look ahead" choices of the expiry report. */
export const EXPIRY_WINDOWS = ["30", "60", "90", "180", "365"];

/** This year as "2026". */
export function thisYear() {
  return String(new Date().getFullYear());
}

/**
 * Read the filters from the URL (?section=it&year=2026…). Anything unknown or
 * malformed becomes "all", so a hand-edited URL can never break a report.
 */
export function parseFilters(params: Record<string, string | string[] | undefined>): ReportFilters {
  const one = (name: string) => (typeof params[name] === "string" ? (params[name] as string) : "");
  const section = one("section");
  const status = one("status");
  const year = one("year");
  const days = one("days");
  const bought = one("bought");
  return {
    section: SECTIONS.some((s) => s.value === section) ? (section as AssetSection) : "",
    category: isUuid(one("category")) ? one("category") : "",
    department: isUuid(one("department")) ? one("department") : "",
    location: isUuid(one("location")) ? one("location") : "",
    status: (ASSET_STATUSES as string[]).includes(status) ? (status as AssetStatus) : "",
    year: /^\d{4}$/.test(year) ? year : thisYear(),
    days: EXPIRY_WINDOWS.includes(days) ? days : "90",
    bought: /^\d{4}$/.test(bought) ? bought : "",
  };
}

/** The filters of one report as a URL query ("section=it&year=2026"), empty ones left out. */
export function filtersToQuery(filters: ReportFilters, names: FilterName[]) {
  const query = new URLSearchParams();
  for (const name of names) if (filters[name]) query.set(name, filters[name]);
  return query.toString();
}
