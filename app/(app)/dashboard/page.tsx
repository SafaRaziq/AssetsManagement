import Link from "next/link";
import {
  Archive, ArrowRight, ArrowRightLeft, CircleCheck, HandHelping, type LucideIcon, Package, ShieldAlert,
  Sparkles, UserCheck, Wallet, Wrench,
} from "lucide-react";
import { AssetPicture } from "@/components/assets/asset-picture";
import { AttentionMenu } from "@/components/dashboard/attention-menu";
import { ChartTabs } from "@/components/dashboard/chart-tabs";
import {
  DepartmentColumns, HorizontalBars, LegendDoughnut, PairedColumns, SimpleColumns, StatusDoughnut, ValueByYearLine,
} from "@/components/dashboard/charts";
import { CountUp } from "@/components/dashboard/count-up";
import { DashboardFilters } from "@/components/dashboard/dashboard-filters";
import { DashboardGroup } from "@/components/dashboard/dashboard-group";
import { DashboardLink, DashboardNav } from "@/components/dashboard/dashboard-nav";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { displayPhotoUrls } from "@/lib/asset-pages";
import { ASSET_STATUSES, SECTIONS, STATUS_LABELS, holderLabel, type AssetSection } from "@/lib/assets";
import { cookies } from "next/headers";
import { DASHBOARD_HIDDEN_COOKIE, dashboardHref, hiddenGroupsFrom, type DashboardFilterValues } from "@/lib/dashboard";
import { formatDate, formatMoney, formatTimeAgo, MONTH_NAMES } from "@/lib/format";
import { requireUser } from "@/lib/auth";
import { TIME_ZONE } from "@/lib/config";
import { requireOrg } from "@/lib/org";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, can } from "@/lib/permissions";
import { bookValue, buildReport, fetchAll } from "@/lib/report-data";
import { parseFilters } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import { cn, isUuid } from "@/lib/utils";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Dashboard" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Dashboard: headline numbers, a tile per section and charts about the asset register.
 *
 * Filters (in the URL, set by components/dashboard/dashboard-filters.tsx, see lib/dashboard.ts):
 *   ?year=2025       only assets BOUGHT in that year (purchase_date)
 *   &month=3         ... and in that month of the year (only together with a year)
 *   ?section=it      only one section of the Asset menu (IT, vehicles…)
 *   ?category=<id>   only one category
 * The page (a Server Component) loads the assets once, keeps the ones that match
 * the filters and counts them in JavaScript; the charts (components/dashboard/
 * charts.tsx, Chart.js) only draw the totals. RLS decides which assets are
 * counted: managers, viewers and auditors see the whole company, staff only
 * their own assets.
 */
export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const { organization, role } = await requireOrg();
  const user = await requireUser();
  const seesAll = can(role, "viewAllAssets");
  const supabase = await createClient();
  const params = await searchParams;
  const t = await getT(); // English / Malay (lib/i18n)
  // Dashboard groups the user hid earlier (their "Hide" button; see lib/dashboard.ts).
  const hiddenGroups = hiddenGroupsFrom((await cookies()).get(DASHBOARD_HIDDEN_COOKIE)?.value);

  // ---- 1. Read the filters from the URL (anything strange counts as "all").
  const one = (name: string) => (typeof params[name] === "string" ? (params[name] as string) : "");
  const year = /^\d{4}$/.test(one("year")) ? one("year") : "";
  const filters: DashboardFilterValues = {
    year,
    month: year && /^([1-9]|1[0-2])$/.test(one("month")) ? one("month") : "",
    section: SECTIONS.some((s) => s.value === one("section")) ? one("section") : "",
    category: isUuid(one("category")) ? one("category") : "",
  };

  // ---- 2. Load the data: all assets (page by page past 1,000 rows), categories, my name.
  const [assets, { data: categoryRows }, { data: profile }] = await Promise.all([
    fetchAll((from, to) => supabase.from("assets")
      .select("id, asset_tag, name, status, purchase_cost, purchase_date, warranty_expiry, created_at, category_id, assigned_department_id, category:asset_categories(name, section, useful_life_months), department:departments!assets_organization_id_department_id_fkey(name), location:locations(name)")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .range(from, to)),
    supabase.from("asset_categories").select("id, name, section, min_available").eq("organization_id", organization.id).order("name"),
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);
  const categories = categoryRows ?? [];
  const firstName = (profile?.full_name ?? "").trim().split(" ")[0] || "there";

  // Years that have purchases (for the year filter), newest first.
  const purchaseYears = [...new Set(assets.flatMap((a) => (a.purchase_date ? [a.purchase_date.slice(0, 4)] : [])))]
    .sort().reverse();

  // ---- 3. Keep only the assets that match the filters.
  // The purchase period: "2025" (a year) or "2025-03" (a month); purchase_date looks like "2025-03-14".
  const yearMonth = (y: string, m: number | string) => `${y}-${String(m).padStart(2, "0")}`;
  const period = filters.month ? yearMonth(filters.year, filters.month) : filters.year;
  const inSectionAndCategory = (a: (typeof assets)[number]) =>
    (!filters.section || a.category?.section === filters.section) &&
    (!filters.category || a.category_id === filters.category);
  //   inPeriod: filtered on year / month only (used for the section tiles, so all 5 stay visible).
  const inPeriod = assets.filter((a) => !period || a.purchase_date?.startsWith(period));
  const shown = inPeriod.filter(inSectionAndCategory);
  // For the month list: how many assets (of this section / category) were bought in each month of the year.
  const monthCounts = MONTH_NAMES.map((_, i) => filters.year
    ? assets.filter((a) => inSectionAndCategory(a) && a.purchase_date?.startsWith(yearMonth(filters.year, i + 1))).length
    : 0);
  // Today in the company time zone (for the "This month" button), e.g. ["2026", "12"].
  const [thisYear, thisMonth] = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: TIME_ZONE })
    .format(new Date()).split("-");
  // Disposed assets are history: they don't count towards what the company owns now.
  const active = shown.filter((a) => a.status !== "disposed");

  // ---- 4. Headline numbers.
  const totalValue = active.reduce((sum, a) => sum + Number(a.purchase_cost ?? 0), 0);
  const disposed = shown.length - active.length;
  const inUse = active.filter((a) => a.status === "in_use").length;
  // Of those, held by a whole department (shared printer, Wi-Fi, TV...) instead of a person.
  const sharedInUse = active.filter((a) => a.status === "in_use" && a.assigned_department_id).length;
  const available = active.filter((a) => a.status === "available").length;
  const inRepair = active.filter((a) => a.status === "under_maintenance").length;
  const damaged = active.filter((a) => a.status === "damaged").length;
  const percent = (n: number) => (active.length ? Math.round((n / active.length) * 100) : 0);
  const money = (n: number) => formatMoney(n, organization.currency);

  // ---- 5. Section tiles: count and value per section (year / month filter applied).
  const sectionStats = SECTIONS.map((s) => {
    const list = inPeriod.filter((a) => a.status !== "disposed" && a.category?.section === s.value);
    return { ...s, count: list.length, worth: list.reduce((sum, a) => sum + Number(a.purchase_cost ?? 0), 0) };
  });
  const biggestSection = Math.max(1, ...sectionStats.map((s) => s.count));

  // ---- 6. Chart data.
  // Doughnut: every status in the fixed order, including disposed.
  const statusSlices = ASSET_STATUSES.map((st) => ({
    key: st, label: t(STATUS_LABELS[st]), count: shown.filter((a) => a.status === st).length,
  }));

  // Columns: assets per department, biggest first. More than 8 departments would
  // need more than 8 colours, so the smallest are joined as "Other".
  const deptCounts = new Map<string, number>();
  for (const a of active) {
    const name = a.department?.name ?? t("No department");
    deptCounts.set(name, (deptCounts.get(name) ?? 0) + 1);
  }
  let byDepartment = [...deptCounts.entries()].sort((x, y) => y[1] - x[1]);
  if (byDepartment.length > 8) {
    const other = byDepartment.slice(7).reduce((sum, [, n]) => sum + n, 0);
    byDepartment = [...byDepartment.slice(0, 7), [t("Other"), other]];
  }

  // Line: purchase value per YEAR (every year from first to last), per MONTH when
  // a year is chosen, per DAY when a month is chosen. Disposed assets count here:
  // they were bought. timeLinks: clicking a year opens its months, a month its days.
  let timeLabels: string[] = [];
  let timeValues: number[] = [];
  let timeLinks: string[] | undefined;
  const costOf = (list: typeof shown) => list.reduce((sum, a) => sum + Number(a.purchase_cost ?? 0), 0);
  if (filters.month) {
    // Day 0 of the NEXT month = the last day of this month (28, 29, 30 or 31).
    const days = new Date(Number(filters.year), Number(filters.month), 0).getDate();
    timeLabels = Array.from({ length: days }, (_, i) => String(i + 1));
    timeValues = timeLabels.map((_, i) => costOf(shown.filter((a) => Number(a.purchase_date?.slice(8, 10)) === i + 1)));
  } else if (filters.year) {
    timeLabels = MONTHS.map((m) => t(m));
    timeValues = MONTHS.map((_, i) => costOf(shown.filter((a) => Number(a.purchase_date?.slice(5, 7)) === i + 1)));
    timeLinks = MONTHS.map((_, i) => dashboardHref({ ...filters, month: String(i + 1) }));
  } else {
    const valueByYear = new Map<number, number>();
    for (const a of shown) {
      if (!a.purchase_date) continue;
      const year = Number(a.purchase_date.slice(0, 4));
      valueByYear.set(year, (valueByYear.get(year) ?? 0) + Number(a.purchase_cost ?? 0));
    }
    const sorted = [...valueByYear.keys()].sort();
    for (let y = sorted[0]; y <= sorted.at(-1)!; y++) {
      timeLabels.push(String(y));
      timeValues.push(valueByYear.get(y) ?? 0);
    }
    timeLinks = timeLabels.map((y) => dashboardHref({ ...filters, year: y }));
  }

  // Top categories: the 6 categories with the most current assets (a simple bar list).
  const catCounts = new Map<string, { id: string; name: string; count: number }>();
  for (const a of active) {
    if (!a.category_id) continue;
    const entry = catCounts.get(a.category_id) ?? { id: a.category_id, name: a.category?.name ?? "?", count: 0 };
    entry.count++;
    catCounts.set(a.category_id, entry);
  }
  const topCategories = [...catCounts.values()].sort((x, y) => y.count - x.count).slice(0, 6);
  const topMax = Math.max(1, ...topCategories.map((c) => c.count));

  // Recently added: the 5 newest assets (the query is sorted by created_at), with pictures.
  const recent = shown.slice(0, 5);
  const photos = await displayPhotoUrls(recent.map((a) => a.id), "thumb");

  // Expiry alerts (warranty, road tax…) for the next 30 days: the same data as the
  // "Warranty & expiry alerts" report, then only the assets that match the filters.
  const shownTags = new Set(shown.map((a) => a.asset_tag));
  const expiry = seesAll
    ? await buildReport("expiry", parseFilters({ days: "30" }),
        { supabase, organizationId: organization.id, currency: organization.currency })
    : null;
  const expiryRows = (expiry?.rows ?? []).filter((r) => shownTags.has(r[4] as string));
  // Coming up first (soonest first), then what already expired (most recent first).
  const expiryList = [...expiryRows.filter((r) => (r[2] as number) >= 0), ...expiryRows.filter((r) => (r[2] as number) < 0).reverse()];
  const expiredCount = expiryList.filter((r) => (r[2] as number) < 0).length;

  // ---- 7. Low stock / availability alert.
  // Every category with a "Minimum available" (Master data → Asset categories): how many of its
  // assets are Available right now. The purchase year/month filter is NOT used here: a laptop
  // bought in 2023 is just as ready for a new employee as one bought this year.
  const stock = categories
    .filter((c) => c.min_available !== null)
    .filter((c) => (!filters.section || c.section === filters.section) && (!filters.category || c.id === filters.category))
    .map((c) => ({
      ...c,
      minimum: c.min_available as number,
      available: assets.filter((a) => a.category_id === c.id && a.status === "available").length,
    }))
    // Shortest first: the categories most below their minimum come first.
    .sort((a, b) => (a.available - a.minimum) - (b.available - b.minimum) || a.name.localeCompare(b.name));
  const lowStock = stock.filter((c) => c.available < c.minimum).length;

  // ---- 8. Waiting for someone (counts only; RLS decides what this user may count)
  //         and the latest relocations (asset_movements).
  const waitingCount = (query: PromiseLike<{ count: number | null }>) => query.then((r) => r.count ?? 0);
  const [requestsWaiting, returnsWaiting, itemsToReview, itemsToComplete, disposalsToReview, disposalsToComplete, roleRequestsWaiting, movementResult] = seesAll
    ? await Promise.all([
        waitingCount(supabase.from("asset_requests").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).eq("status", "pending")),
        waitingCount(supabase.from("asset_returns").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).eq("status", "pending")),
        waitingCount(supabase.from("item_requests").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).eq("status", "pending")),
        waitingCount(supabase.from("item_requests").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).eq("status", "approved")),
        waitingCount(supabase.from("disposal_requests").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).eq("status", "pending")),
        waitingCount(supabase.from("disposal_requests").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).eq("status", "approved")),
        role === "admin"
          ? waitingCount(supabase.from("role_requests").select("id", { count: "exact", head: true })
              .eq("organization_id", organization.id).eq("status", "pending"))
          : Promise.resolve(0),
        supabase.from("asset_movements")
          .select("id, moved_at, asset:assets(id, asset_tag, name), to_employee:employees!asset_movements_organization_id_to_employee_id_fkey(full_name), to_department:departments!asset_movements_to_department_fk(name), to_location:locations!asset_movements_organization_id_to_location_id_fkey(name)")
          .eq("organization_id", organization.id)
          .order("moved_at", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(6),
      ])
    : [0, 0, 0, 0, 0, 0, 0, null];
  const movements = movementResult?.data ?? [];
  // One line per kind of request: text, how many, where to handle it.
  const waiting = [
    { label: t("Asset requests to approve"), count: requestsWaiting, href: "/asset-requests" },
    { label: t("Asset returns to receive"), count: returnsWaiting, href: "/asset-requests" },
    { label: t("Replacement / upgrade requests to approve"), count: itemsToReview, href: "/item-requests" },
    { label: t("Approved replacements / upgrades to complete"), count: itemsToComplete, href: "/item-requests" },
    { label: t("Disposals to approve"), count: disposalsToReview, href: "/disposals" },
    { label: t("Approved disposals to complete"), count: disposalsToComplete, href: "/disposals" },
    ...(role === "admin" ? [{ label: t("Role change requests"), count: roleRequestsWaiting, href: "/settings/members" }] : []),
  ];
  const waitingTotal = waiting.reduce((sum, w) => sum + w.count, 0);
  // The number on the "Needs attention" button: waiting requests + low stock + dates ending soon (not the old expired ones).
  const attentionCount = waitingTotal + lowStock + expiryList.filter((r) => (r[2] as number) >= 0).length;

  // ---- 9. The extra charts (all about the assets in service = `active`).
  // Today in the company time zone, e.g. "2026-12-23".
  const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
  const book = (a: (typeof active)[number]) =>
    bookValue(a.purchase_cost === null ? null : Number(a.purchase_cost), a.purchase_date, a.category?.useful_life_months ?? null, todayStr) ?? 0;
  const totalBook = active.reduce((sum, a) => sum + book(a), 0);

  // Purchase cost and book value per asset group (biggest first).
  const valueByGroup = SECTIONS.map((sec) => {
    const list = active.filter((a) => a.category?.section === sec.value);
    return {
      label: t(sec.label), count: list.length,
      cost: Math.round(list.reduce((sum, a) => sum + Number(a.purchase_cost ?? 0), 0)),
      book: Math.round(list.reduce((sum, a) => sum + book(a), 0)),
    };
  }).filter((g) => g.count > 0).sort((a, b) => b.cost - a.cost);

  // Asset age: whole months since purchase, put in 6 buckets.
  const monthsOld = (date: string) => {
    const [y1, m1] = date.split("-").map(Number);
    const [y2, m2] = todayStr.split("-").map(Number);
    return (y2 - y1) * 12 + (m2 - m1);
  };
  const ageBuckets = [
    { label: t("< 1 year"), test: (m: number) => m < 12 },
    { label: t("1-2 years"), test: (m: number) => m >= 12 && m < 24 },
    { label: t("2-3 years"), test: (m: number) => m >= 24 && m < 36 },
    { label: t("3-5 years"), test: (m: number) => m >= 36 && m < 60 },
    { label: t("5+ years"), test: (m: number) => m >= 60 },
  ].map((b) => ({ label: b.label, count: active.filter((a) => a.purchase_date && b.test(monthsOld(a.purchase_date))).length }));
  const noDate = active.filter((a) => !a.purchase_date).length;
  if (noDate) ageBuckets.push({ label: t("No date"), count: noDate });

  // Assets per room (top 7, the rest as "Other").
  const locationCounts = new Map<string, number>();
  for (const a of active) {
    const name = a.location?.name ?? t("No location");
    locationCounts.set(name, (locationCounts.get(name) ?? 0) + 1);
  }
  let byLocation = [...locationCounts].sort((a, b) => b[1] - a[1]);
  if (byLocation.length > 8) {
    const other = byLocation.slice(7).reduce((sum, [, n]) => sum + n, 0);
    byLocation = [...byLocation.slice(0, 7), [t("Other"), other]];
  }

  // Warranty state of the assets in service.
  const in90 = new Date(Date.parse(todayStr) + 90 * 86_400_000).toISOString().slice(0, 10);
  const warrantySlices = [
    { label: t("Under warranty"), color: "good" as const, count: active.filter((a) => a.warranty_expiry && a.warranty_expiry > in90).length },
    { label: t("Ends within 90 days"), color: "warning" as const,
      count: active.filter((a) => a.warranty_expiry && a.warranty_expiry >= todayStr && a.warranty_expiry <= in90).length },
    { label: t("Expired"), color: "bad" as const, count: active.filter((a) => a.warranty_expiry && a.warranty_expiry < todayStr).length },
    { label: t("No warranty date"), color: "none" as const, count: active.filter((a) => !a.warranty_expiry).length },
  ];

  // Maintenance cost of completed jobs per month, the last 12 months (only the assets shown).
  const maintMonths = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(Number(thisYear), Number(thisMonth) - 1 - (11 - i), 1));
    return d.toISOString().slice(0, 7); // "2026-01"
  });
  const shownIds = new Set(shown.map((a) => a.id));
  const { data: maintRows } = seesAll
    ? await supabase.from("maintenance_records").select("asset_id, cost, completed_on")
        .eq("organization_id", organization.id).eq("status", "completed").gte("completed_on", `${maintMonths[0]}-01`)
    : { data: [] };
  const maintLabels = maintMonths.map((ym) => `${t(MONTHS[Number(ym.slice(5)) - 1])} ${ym.slice(2, 4)}`);
  const maintValues = maintMonths.map((ym) => Math.round((maintRows ?? [])
    .filter((r) => shownIds.has(r.asset_id) && r.completed_on?.startsWith(ym))
    .reduce((sum, r) => sum + Number(r.cost ?? 0), 0)));

  // ---- Staff only: their own requests (RLS returns only their own rows) and pictures of what they hold.
  const [myAssetRequests, myReturns, myItemRequests] = seesAll ? [[], [], []] : await Promise.all([
    supabase.from("asset_requests").select("status").eq("requested_by", user.id).then((r) => r.data ?? []),
    supabase.from("asset_returns").select("status").eq("requested_by", user.id).then((r) => r.data ?? []),
    supabase.from("item_requests").select("status").then((r) => r.data ?? []),
  ]);
  const allMine: string[] = [...myAssetRequests, ...myReturns, ...myItemRequests].map((r) => r.status);
  // Every kind of request in five plain steps (an approved replacement is still being done).
  const requestSteps = [
    { label: t("Waiting"), count: allMine.filter((s) => s === "pending").length },
    { label: t("Being done"), count: myItemRequests.filter((r) => r.status === "approved").length },
    { label: t("Done"), count: myAssetRequests.filter((r) => r.status === "approved").length
        + myReturns.filter((r) => r.status === "received").length + myItemRequests.filter((r) => r.status === "completed").length },
    { label: t("Rejected"), count: allMine.filter((s) => s === "rejected").length },
    { label: t("Cancelled"), count: allMine.filter((s) => s === "cancelled").length },
  ];
  const myOpenRequests = requestSteps[0].count + requestSteps[1].count;
  const myHeld = seesAll ? [] : active.slice(0, 6);
  const myPhotos = seesAll ? new Map() : await displayPhotoUrls(myHeld.map((a) => a.id), "thumb");
  const myWarrantySoon = warrantySlices[1].count;

  // A sentence that says what is being shown, e.g. "IT assets · Laptop · bought in March 2025".
  const monthName = filters.month ? t(MONTH_NAMES[Number(filters.month) - 1]) : "";
  const filterText = [
    filters.section && t(SECTIONS.find((s) => s.value === filters.section)?.label ?? ""),
    filters.category && categories.find((c) => c.id === filters.category)?.name,
    filters.month ? t("bought in {month} {year}", { month: monthName, year: filters.year })
      : filters.year && t("bought in {year}", { year: filters.year }),
  ].filter(Boolean).join(" · ") || t("All assets, all years");

  return (
    // DashboardNav: while a new filter is counted, the page fades a little and shows "Updating…".
    <DashboardNav>
      {/* ---- Welcome banner with the filters ---- */}
      <div className="animate-fade-up relative overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/15 via-primary/5 to-transparent p-6">
        {/* A big sparkle that turns very slowly: a little life in the banner (stops for "reduce motion"). */}
        <Sparkles className="pointer-events-none absolute -right-4 -top-4 size-32 animate-[spin_40s_linear_infinite] text-primary/10 motion-reduce:animate-none" aria-hidden />
        <div className="relative grid gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground" title={ROLE_DESCRIPTIONS[role]}>
                {organization.name} · {t(ROLE_LABELS[role])}
              </p>
              <h1 className="text-2xl font-semibold sm:text-3xl">{t(greeting())}, {firstName}</h1>
              {seesAll && <p className="mt-1 text-sm text-muted-foreground">{t("Showing:")} <b className="text-foreground">{filterText}</b></p>}
            </div>
            {/* "Needs attention" drop-down: waiting requests, low stock, expiring dates. */}
            {seesAll && (
              <AttentionMenu count={attentionCount}>
                <AttentionSection title={t("Waiting for approval")} count={waitingTotal}>
                  {waitingTotal === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("Nothing is waiting.")}</p>
                  ) : (
                    <ul className="grid gap-0.5">
                      {waiting.filter((w) => w.count > 0).map((w) => (
                        <li key={w.label}>
                          <Link href={w.href} className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                            <span>{w.label}</span>
                            <span className="min-w-6 rounded-full bg-primary px-1.5 text-center text-xs font-semibold text-primary-foreground tabular-nums">{w.count}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </AttentionSection>

                <AttentionSection title={t("Low stock alert")} count={lowStock}>
                  {stock.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("Set a \"Minimum available\" on a category (e.g. Laptop = 5) to be warned when the store runs low.")}{" "}
                      {can(role, "manageMasterData") && (
                        <Link href="/master-data/categories" className="text-primary hover:underline">{t("Asset categories")}</Link>
                      )}
                    </p>
                  ) : (
                    <ul className="grid gap-2">
                      {stock.slice(0, 6).map((c) => {
                        const short = c.available < c.minimum;
                        return (
                          <li key={c.id} className="grid gap-1">
                            <span className="flex items-baseline justify-between gap-2 text-sm">
                              <span className="font-medium">{c.name}</span>
                              <span className={cn("tabular-nums", short ? "font-semibold text-destructive" : "text-muted-foreground")}>
                                {t("{a} available · min. {b}", { a: c.available, b: c.minimum })}
                              </span>
                            </span>
                            <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                              <span className={cn("block h-full rounded-full", short ? "bg-destructive" : "bg-emerald-500")}
                                style={{ width: `${c.minimum ? Math.min(100, (c.available / c.minimum) * 100) : 100}%` }} />
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </AttentionSection>

                <AttentionSection title={t("Expiring soon")} count={expiryList.length - expiredCount}
                  action={<Link href="/reports/expiry" className="text-xs text-primary hover:underline">{t("Full report")}</Link>}>
                  {expiryList.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("Nothing expires in the next 30 days.")}</p>
                  ) : (
                    <ul className="grid gap-2 text-sm">
                      {expiryList.slice(0, 5).map(([, date, left, what, tag, name]) => (
                        <li key={`${tag}-${what}`} className="grid gap-0.5">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate font-medium">{name}</span>
                            <span className={cn("shrink-0 text-xs", (left as number) < 0 ? "font-medium text-destructive" : "text-amber-700 dark:text-amber-400")}>
                              {(left as number) < 0 ? t("expired {date}", { date: formatDate(date as string) }) : t("{date} ({n} days)", { date: formatDate(date as string), n: left as number })}
                            </span>
                          </span>
                          <span className="truncate text-xs text-muted-foreground"><span className="font-mono">{tag}</span> · {t(String(what))}</span>
                        </li>
                      ))}
                      {expiryList.length > 5 && <li className="text-xs text-muted-foreground">{t("and {n} more…", { n: expiryList.length - 5 })}</li>}
                    </ul>
                  )}
                </AttentionSection>
              </AttentionMenu>
            )}
          </div>
          {seesAll && (
            <DashboardFilters values={filters} years={purchaseYears} monthCounts={monthCounts}
              today={{ year: thisYear, month: String(Number(thisMonth)) }} categories={categories} />
          )}
          {/* The headline numbers as one slim strip (was six big tiles). On wide screens the last
              column (total value) is as wide as its amount ("auto"), so RM 1,058,489.00 is never cut off. */}
          {seesAll && (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-3 xl:grid-cols-[repeat(5,minmax(0,1fr))_auto]">
              <Stat icon={Package} label={t("Registered")} value={<CountUp value={shown.length} />}
                note={t("{n} disposed", { n: disposed })} />
              <Stat icon={CircleCheck} label={t("Available")} value={<CountUp value={available} />}
                note={t("{n}% spare, ready to hand out", { n: percent(available) })} tone="text-emerald-600 dark:text-emerald-400" />
              <Stat icon={UserCheck} label={t("Assigned")} value={<CountUp value={inUse} />}
                note={t("{p} with staff · {d} shared", { p: inUse - sharedInUse, d: sharedInUse })} tone="text-blue-600 dark:text-blue-400" />
              <Stat icon={Wrench} label={t("Under maintenance")} value={<CountUp value={inRepair} />}
                note={t("{n} damaged", { n: damaged })} tone="text-amber-600 dark:text-amber-400" />
              <Stat icon={Archive} label={t("Disposed")} value={<CountUp value={disposed} />} note={t("Kept as history")} />
              <Stat icon={Wallet} label={t("Total asset value")} value={<CountUp value={totalValue} currency={organization.currency} />}
                note={t("Book value now: {amount}", { amount: money(totalBook) })} tone="text-violet-600 dark:text-violet-400" />
            </dl>
          )}
        </div>
      </div>

      {seesAll ? (
        <>
          {/* ---- 1. Charts first, in tabs (only the open tab is drawn) ---- */}
          <ChartTabs tabs={[
            { id: "overview", label: t("Overview"), content: (
              <>
                <div className="grid gap-6 lg:grid-cols-2">
            <Card className="animate-fade-up" style={{ "--i": 1 } as React.CSSProperties}>
              <CardHeader>
                <CardTitle>{t("Assets by status")}</CardTitle>
                <CardDescription>{t("Share of the assets shown, including disposed")}</CardDescription>
              </CardHeader>
              <CardContent><StatusDoughnut slices={statusSlices} /></CardContent>
            </Card>
              <Card className="animate-fade-up" style={{ "--i": 2 } as React.CSSProperties}>
                <CardHeader>
                  <CardTitle>{t("Value by asset group")}</CardTitle>
                  <CardDescription>{t("What was paid for the assets in service, per asset group")}</CardDescription>
                </CardHeader>
                <CardContent>
                  {valueByGroup.length ? (
                    <HorizontalBars labels={valueByGroup.map((g) => g.label)} values={valueByGroup.map((g) => g.cost)}
                      currency={organization.currency} ariaLabel={t("Value by asset group")} />
                  ) : <p className="text-sm text-muted-foreground">{t("No assets match these filters.")}</p>}
                </CardContent>
              </Card>
                </div>
                <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <Card className="animate-fade-up" style={{ "--i": 3 } as React.CSSProperties}>
              <CardHeader>
                <CardTitle>
                  {filters.month ? t("Purchases per day in {month} {year}", { month: monthName, year: filters.year })
                    : filters.year ? t("Purchases per month in {year}", { year: filters.year })
                    : t("Purchase value by year")}
                </CardTitle>
                <CardDescription>
                  {t("Total purchase cost of the assets bought, in {currency}", { currency: organization.currency })}
                  {/* Say what a click on the chart does. */}
                  {!filters.month && <> · {filters.year ? t("Click a month to see its days.") : t("Click a year to see its months.")}</>}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {timeLabels.length ? (
                  <ValueByYearLine labels={timeLabels} values={timeValues} currency={organization.currency} links={timeLinks}
                    columns={Boolean(filters.month)} />
                ) : <p className="text-sm text-muted-foreground">{t("No purchase dates yet.")}</p>}
              </CardContent>
            </Card>
            <Card className="animate-fade-up" style={{ "--i": 4 } as React.CSSProperties}>
              <CardHeader>
                <CardTitle>{t("Top categories")}</CardTitle>
                <CardDescription>{t("Most assets, not counting disposed. Click one to filter.")}</CardDescription>
              </CardHeader>
              <CardContent>
                {topCategories.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("No assets match these filters.")}</p>
                ) : (
                  <ul className="grid gap-3 text-sm">
                    {topCategories.map((c, index) => {
                      const href = dashboardHref({ ...filters, category: c.id });
                      return (
                        <li key={c.id}>
                          <DashboardLink href={href} className="group grid gap-1" title={t("{name}: {n} assets", { name: c.name, n: c.count })}>
                            <span className="flex justify-between gap-2">
                              <span className="truncate group-hover:underline">{c.name}</span>
                              <span className="font-medium tabular-nums">{c.count}</span>
                            </span>
                            <span className="h-2 rounded-full bg-muted">
                              <span className="animate-grow-x block h-full rounded-full bg-primary transition-[width] duration-700"
                                style={{ width: `${(c.count / topMax) * 100}%`, "--i": 15 + index } as React.CSSProperties} />
                            </span>
                          </DashboardLink>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
                </div>
              </>
            ) },
            { id: "value", label: t("Value & age"), content: (
              <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
              <Card className="animate-fade-up" style={{ "--i": 1 } as React.CSSProperties}>
                <CardHeader>
                  <CardTitle>{t("Purchase cost and value now")}</CardTitle>
                  <CardDescription>{t("Book value = purchase cost minus straight-line depreciation over the category's useful life")}</CardDescription>
                </CardHeader>
                <CardContent>
                  {valueByGroup.length ? (
                    <PairedColumns labels={valueByGroup.map((g) => g.label)} currency={organization.currency}
                      first={{ label: t("Purchase cost"), values: valueByGroup.map((g) => g.cost) }}
                      second={{ label: t("Book value now"), values: valueByGroup.map((g) => g.book) }}
                      ariaLabel={t("Purchase cost and value now")} />
                  ) : <p className="text-sm text-muted-foreground">{t("No assets match these filters.")}</p>}
                </CardContent>
              </Card>
              <Card className="animate-fade-up" style={{ "--i": 2 } as React.CSSProperties}>
                <CardHeader>
                  <CardTitle>{t("Asset age")}</CardTitle>
                  <CardDescription>{t("How long ago the assets in service were bought")}</CardDescription>
                </CardHeader>
                <CardContent>
                  <SimpleColumns labels={ageBuckets.map((b) => b.label)} values={ageBuckets.map((b) => b.count)}
                    colorIndex={6} ariaLabel={t("Asset age")} />
                </CardContent>
              </Card>
              </div>
            ) },
            { id: "places", label: t("Departments & rooms"), content: (
              <div className="grid gap-6 lg:grid-cols-2">
            <Card className="animate-fade-up" style={{ "--i": 1 } as React.CSSProperties}>
              <CardHeader>
                <CardTitle>{t("Assets by department")}</CardTitle>
                <CardDescription>{t("Number of assets, not counting disposed")}</CardDescription>
              </CardHeader>
              <CardContent>
                {byDepartment.length ? (
                  <DepartmentColumns labels={byDepartment.map(([name]) => name)} values={byDepartment.map(([, n]) => n)} />
                ) : <p className="text-sm text-muted-foreground">{t("No assets match these filters.")}</p>}
              </CardContent>
            </Card>
              <Card className="animate-fade-up" style={{ "--i": 2 } as React.CSSProperties}>
                <CardHeader>
                  <CardTitle>{t("Assets by location")}</CardTitle>
                  <CardDescription>{t("Where the assets in service are kept (top rooms)")}</CardDescription>
                </CardHeader>
                <CardContent>
                  {byLocation.length ? (
                    <HorizontalBars labels={byLocation.map(([name]) => name)} values={byLocation.map(([, n]) => n)}
                      colorIndex={2} ariaLabel={t("Assets by location")} />
                  ) : <p className="text-sm text-muted-foreground">{t("No assets match these filters.")}</p>}
                </CardContent>
              </Card>
              </div>
            ) },
            { id: "care", label: t("Warranty & maintenance"), content: (
              <div className="grid gap-6 lg:grid-cols-2">
              <Card className="animate-fade-up" style={{ "--i": 1 } as React.CSSProperties}>
                <CardHeader>
                  <CardTitle>{t("Warranty status")}</CardTitle>
                  <CardDescription>{t("Assets in service, by their warranty end date")}</CardDescription>
                </CardHeader>
                <CardContent>
                  <LegendDoughnut slices={warrantySlices} centerLabel={t("assets")} ariaLabel={t("Warranty status")} />
                </CardContent>
              </Card>
              <Card className="animate-fade-up" style={{ "--i": 2 } as React.CSSProperties}>
                <CardHeader>
                  <CardTitle>{t("Maintenance cost")}</CardTitle>
                  <CardDescription>{t("Completed jobs in the last 12 months, in {currency}", { currency: organization.currency })}</CardDescription>
                </CardHeader>
                <CardContent>
                  <SimpleColumns labels={maintLabels} values={maintValues} currency={organization.currency}
                    colorIndex={3} ariaLabel={t("Maintenance cost")} />
                </CardContent>
              </Card>
              </div>
            ) },
          ]} />

          {/* ---- 2. Optional groups below the charts; each has a Hide button (remembered in a cookie). ---- */}
          <DashboardGroup id="groups" title={t("Asset groups")} defaultHidden={hiddenGroups.includes("groups")}
            summary={sectionStats.map((s) => `${t(s.label)} ${s.count}`).join(" · ")}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {sectionStats.map((s, index) => {
              const activeTile = filters.section === s.value;
              // Click = only this section (the period stays); click again = all sections.
              const href = dashboardHref({ year: filters.year, month: filters.month, section: activeTile ? "" : s.value });
              return (
                <DashboardLink key={s.value} href={href}
                  style={{ "--i": 5 + index } as React.CSSProperties}
                  className={cn("animate-fade-up group rounded-xl border bg-gradient-to-br to-transparent p-4 transition hover:-translate-y-1 hover:shadow-lg",
                    s.tint, activeTile && "ring-2 ring-primary")}>
                  <div className="flex items-center justify-between">
                    <span className={cn("flex size-9 items-center justify-center rounded-lg transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6", s.tile)}>
                      <s.icon className="size-4" />
                    </span>
                    <span className="text-2xl font-semibold"><CountUp value={s.count} /></span>
                  </div>
                  <p className="mt-3 text-sm font-medium">{t(s.label)}</p>
                  <p className="text-xs text-muted-foreground">{money(s.worth)}</p>
                  {/* Share of the biggest section, as a small bar. It grows in when the page opens
                      and slides to its new length when a filter changes. */}
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className={cn("animate-grow-x h-full rounded-full transition-[width] duration-700", s.tile)}
                      style={{ width: `${(s.count / biggestSection) * 100}%`, "--i": 5 + index } as React.CSSProperties} />
                  </div>
                </DashboardLink>
              );
            })}
          </div>
          </DashboardGroup>

          <DashboardGroup id="activity" title={t("Recent activity")} defaultHidden={hiddenGroups.includes("activity")}
            summary={t("{a} movements · {b} newly added", { a: movements.length, b: recent.length })}>
            <div className="grid gap-6 lg:grid-cols-2">
            <Card className="animate-fade-up" style={{ "--i": 12 } as React.CSSProperties}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ArrowRightLeft className="size-4 text-primary" /> {t("Recent asset movements")}
                </CardTitle>
                <CardDescription>{t("The latest relocations, of all assets")}</CardDescription>
              </CardHeader>
              <CardContent>
                {movements.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("No relocations recorded yet.")}</p>
                ) : (
                  <ul className="grid gap-1">
                    {movements.map((m) => (
                      <li key={m.id}>
                        <Link href={m.asset ? `/assets/${m.asset.id}` : "#"} className="grid gap-0.5 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate font-medium">{m.asset?.name ?? "—"}</span>
                            <span className="shrink-0 text-xs text-muted-foreground">{formatTimeAgo(m.moved_at, t)}</span>
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            <span className="font-mono">{m.asset?.asset_tag}</span> →{" "}
                            {/* No holder after the move = back in the store / a room. */}
                            {holderLabel(m.to_employee, m.to_department, t) ?? t("No holder")}
                            {m.to_location?.name && ` · ${m.to_location.name}`}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card className="animate-fade-up" style={{ "--i": 18 } as React.CSSProperties}>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="grid gap-1.5">
                  <CardTitle>{t("Recently added")}</CardTitle>
                  <CardDescription>{t("The newest assets in the register")}</CardDescription>
                </div>
                <Link href="/assets" className="inline-flex shrink-0 items-center gap-1 text-sm text-primary hover:underline">
                  {t("All assets")} <ArrowRight className="size-3.5" />
                </Link>
              </CardHeader>
              <CardContent>
                {recent.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("No assets match these filters.")}</p>
                ) : (
                  <ul className="grid gap-2">
                    {recent.map((a) => (
                      <li key={a.id}>
                        <Link href={`/assets/${a.id}`} className="flex items-center gap-3 rounded-lg p-1.5 hover:bg-accent">
                          <AssetPicture photoUrl={photos.get(a.id)?.url} category={a.category?.name}
                            section={a.category?.section as AssetSection | undefined}
                            className="size-10 shrink-0 rounded-md p-0.5" iconClassName="size-5" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{a.name}</span>
                            <span className="block font-mono text-xs text-muted-foreground">{a.asset_tag}</span>
                          </span>
                          <span className="shrink-0 text-xs text-muted-foreground">{formatTimeAgo(a.created_at, t)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            </div>
          </DashboardGroup>
        </>
      ) : (
        // ---- Staff: only what matters to them, in three small charts and a list.
        <>
          <dl className="animate-fade-up grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4">
            <Stat icon={Package} label={t("Assets I hold")} value={<CountUp value={active.length} />}
              note={t("{n} in use", { n: inUse })} />
            <Stat icon={Wrench} label={t("In repair or damaged")} value={<CountUp value={inRepair + damaged} />}
              note={t("{n} damaged", { n: damaged })} tone="text-amber-600 dark:text-amber-400" />
            <Stat icon={HandHelping} label={t("My open requests")} value={<CountUp value={myOpenRequests} />}
              note={t("{n} in total", { n: allMine.length })} tone="text-blue-600 dark:text-blue-400" />
            <Stat icon={ShieldAlert} label={t("Warranty ends soon")} value={<CountUp value={myWarrantySoon} />}
              note={t("Within 90 days")} tone="text-red-600 dark:text-red-400" />
          </dl>
          {/* Two per row: the doughnuts need room for their legend. */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="animate-fade-up" style={{ "--i": 1 } as React.CSSProperties}>
              <CardHeader>
                <CardTitle>{t("My assets by status")}</CardTitle>
                <CardDescription>{t("Everything assigned to you")}</CardDescription>
              </CardHeader>
              <CardContent><StatusDoughnut slices={statusSlices} /></CardContent>
            </Card>
            <Card className="animate-fade-up" style={{ "--i": 2 } as React.CSSProperties}>
              <CardHeader>
                <CardTitle>{t("Warranty of my assets")}</CardTitle>
                <CardDescription>{t("Report a fault early while the warranty still covers it")}</CardDescription>
              </CardHeader>
              <CardContent>
                <LegendDoughnut slices={warrantySlices} centerLabel={t("assets")} ariaLabel={t("Warranty of my assets")} />
              </CardContent>
            </Card>
            <Card className="animate-fade-up" style={{ "--i": 3 } as React.CSSProperties}>
              <CardHeader>
                <CardTitle>{t("My requests")}</CardTitle>
                <CardDescription>{t("Asset requests, returns, replacements and upgrades")}</CardDescription>
              </CardHeader>
              <CardContent>
                {allMine.length ? (
                  <HorizontalBars labels={requestSteps.map((s) => s.label)} values={requestSteps.map((s) => s.count)}
                    ariaLabel={t("My requests")} colorIndex={2} />
                ) : (
                  <p className="py-10 text-center text-sm text-muted-foreground">{t("You have not sent any request yet.")}</p>
                )}
              </CardContent>
            </Card>
          <Card className="animate-fade-up" style={{ "--i": 4 } as React.CSSProperties}>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>{t("Assets I hold")}</CardTitle>
                <CardDescription>{t("Open one to return it or ask for a replacement or upgrade")}</CardDescription>
              </div>
              <div className="flex gap-3 text-sm">
                <Link href="/asset-requests" className="text-primary hover:underline">{t("Request an asset")}</Link>
                <Link href="/assets" className="text-primary hover:underline">{t("See my assets")}</Link>
              </div>
            </CardHeader>
            <CardContent>
              {myHeld.length === 0 && <p className="text-sm text-muted-foreground">{t("No assets are assigned to you yet.")}</p>}
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {myHeld.map((a) => (
                  <li key={a.id}>
                    <Link href={`/assets/${a.id}`} className="flex items-center gap-3 rounded-lg border p-2 transition-colors hover:bg-muted/50">
                      <AssetPicture photoUrl={myPhotos.get(a.id)?.url} category={a.category?.name}
                        section={a.category?.section as AssetSection | undefined} className="size-12 shrink-0 rounded-md" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{a.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{a.asset_tag} · {t(STATUS_LABELS[a.status])}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          </div>
        </>
      )}
    </DashboardNav>
  );
}

/** "Good morning" / "Good afternoon" / "Good evening" in the company time zone. */
function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: TIME_ZONE }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** One number of the slim strip in the banner: small icon + label, the number, a short note. */
function Stat({ icon: Icon, label, value, note, tone = "text-muted-foreground" }: {
  icon: LucideIcon; label: string; value: React.ReactNode; note: string; tone?: string;
}) {
  return (
    <div className="grid gap-0.5 bg-card/90 px-4 py-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className={cn("size-3.5", tone)} /> {label}</dt>
      {/* whitespace-nowrap (not truncate): a number is never cut off with "…". */}
      <dd className="text-lg font-semibold whitespace-nowrap tabular-nums sm:text-xl">{value}</dd>
      <dd className="truncate text-xs text-muted-foreground">{note}</dd>
    </div>
  );
}

/** One part of the "Needs attention" drop-down: a small heading with a count, then its list. */
function AttentionSection({ title, count, action, children }: {
  title: string; count: number; action?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section className="grid gap-2">
      <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
        <span className={cn("rounded-full px-1.5 tabular-nums", count ? "bg-amber-500/20 text-amber-700 dark:text-amber-300" : "bg-muted")}>{count}</span>
        {action && <span className="ml-auto normal-case tracking-normal">{action}</span>}
      </h3>
      {children}
    </section>
  );
}
