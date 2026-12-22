/**
 * The dashboard's filters, as they are in the URL:
 *   /dashboard?year=2025&month=3&section=it&category=<id>
 * Empty = "all". A month only counts together with a year (March of WHICH year?).
 *
 * Shared by the dashboard page (server) and its filter bar (client), so both
 * build the same links.
 */
export type DashboardFilterValues = { year: string; month: string; section: string; category: string };

/** The dashboard address for these filters; empty values are left out. */
export function dashboardHref(values: Partial<DashboardFilterValues>): string {
  const query = new URLSearchParams();
  // Fixed order, so the same filters always give the same address.
  for (const key of ["year", "month", "section", "category"] as const) {
    const value = values[key];
    if (value && (key !== "month" || values.year)) query.set(key, value);
  }
  return query.size ? `/dashboard?${query}` : "/dashboard";
}
