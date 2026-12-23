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

/**
 * Dashboard groups that can be hidden with their "Hide" button (components/dashboard/dashboard-group.tsx).
 * The choice is kept in a cookie for a year, so the server already draws the page the way the user left it.
 */
export const DASHBOARD_GROUPS = ["glance", "attention", "groups", "charts", "activity"] as const;
export type DashboardGroupId = (typeof DASHBOARD_GROUPS)[number];
export const DASHBOARD_HIDDEN_COOKIE = "dashboard_hidden";
/** Hidden until the user opens them: the per-group tiles repeat the group buttons in the banner. */
export const DEFAULT_HIDDEN_GROUPS: DashboardGroupId[] = ["groups"];

/** Cookie text ("groups,charts", or "-" for nothing hidden) -> the hidden groups. */
export function hiddenGroupsFrom(cookie: string | undefined): DashboardGroupId[] {
  if (cookie === undefined) return DEFAULT_HIDDEN_GROUPS;
  return cookie.split(",").filter((g): g is DashboardGroupId => (DASHBOARD_GROUPS as readonly string[]).includes(g));
}
