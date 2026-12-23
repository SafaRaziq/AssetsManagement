import Link from "next/link";
import {
  Archive, ArrowRight, ArrowRightLeft, CalendarClock, CircleCheck, ClipboardCheck, type LucideIcon, Package,
  PackageX, Sparkles, UserCheck, Wallet, Wrench,
} from "lucide-react";
import { AssetPicture } from "@/components/assets/asset-picture";
import { DepartmentColumns, StatusDoughnut, ValueByYearLine } from "@/components/dashboard/charts";
import { CountUp } from "@/components/dashboard/count-up";
import { DashboardFilters } from "@/components/dashboard/dashboard-filters";
import { DashboardGroup } from "@/components/dashboard/dashboard-group";
import { DashboardLink, DashboardNav } from "@/components/dashboard/dashboard-nav";
import { StatTile } from "@/components/app/stat-tile";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { displayPhotoUrls } from "@/lib/asset-pages";
import { ASSET_STATUSES, SECTIONS, STATUS_LABELS, type AssetSection } from "@/lib/assets";
import { cookies } from "next/headers";
import { DASHBOARD_HIDDEN_COOKIE, dashboardHref, hiddenGroupsFrom, type DashboardFilterValues } from "@/lib/dashboard";
import { formatDate, formatMoney, formatNumber, formatTimeAgo, MONTH_NAMES } from "@/lib/format";
import { requireUser } from "@/lib/auth";
import { TIME_ZONE } from "@/lib/config";
import { requireOrg } from "@/lib/org";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, can } from "@/lib/permissions";
import { buildReport, fetchAll } from "@/lib/report-data";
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
      .select("id, asset_tag, name, status, purchase_cost, purchase_date, warranty_expiry, created_at, category_id, category:asset_categories(name, section), department:departments(name)")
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
          .select("id, moved_at, asset:assets(id, asset_tag, name), to_employee:employees!asset_movements_organization_id_to_employee_id_fkey(full_name), to_location:locations!asset_movements_organization_id_to_location_id_fkey(name)")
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
          <div>
            <p className="text-sm text-muted-foreground" title={ROLE_DESCRIPTIONS[role]}>
              {organization.name} · {t(ROLE_LABELS[role])}
            </p>
            <h1 className="text-2xl font-semibold sm:text-3xl">{t(greeting())}, {firstName}</h1>
            {seesAll && <p className="mt-1 text-sm text-muted-foreground">{t("Showing:")} <b className="text-foreground">{filterText}</b></p>}
          </div>
          {seesAll && (
            <DashboardFilters values={filters} years={purchaseYears} monthCounts={monthCounts}
              today={{ year: thisYear, month: String(Number(thisMonth)) }} categories={categories} />
          )}
        </div>
      </div>

      {seesAll ? (
        <>
          {/* ---- The page in five groups; each can be hidden with its "Hide" button (remembered in a cookie). ---- */}
          <DashboardGroup id="glance" title={t("At a glance")} defaultHidden={hiddenGroups.includes("glance")}
            summary={t("{n} assets · {value}", { n: shown.length, value: money(totalValue) })}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            <KpiTile i={1} icon={Package} tone="bg-sky-500/15 text-sky-700 dark:text-sky-300"
              label={t("Registered assets")} value={<CountUp value={shown.length} />}
              note={t("{a} in service · {b} disposed", { a: active.length, b: disposed })} />
            <KpiTile i={2} icon={CircleCheck} tone="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              label={t("Available")} value={<CountUp value={available} />}
              note={t("{n}% of assets in service", { n: percent(available) })}
              bar={percent(available)} barClass="bg-emerald-500" />
            <KpiTile i={3} icon={UserCheck} tone="bg-blue-500/15 text-blue-700 dark:text-blue-300"
              label={t("Assigned")} value={<CountUp value={inUse} />} note={t("{n}% of assets are with an employee", { n: percent(inUse) })}
              bar={percent(inUse)} barClass="bg-blue-500" />
            <KpiTile i={4} icon={Wrench} tone="bg-amber-500/15 text-amber-700 dark:text-amber-300"
              label={t("Under maintenance")} value={<CountUp value={inRepair} />}
              note={t("{n} more damaged, waiting for repair", { n: damaged })} />
            <KpiTile i={5} icon={Archive} tone="bg-zinc-500/15 text-zinc-700 dark:text-zinc-300"
              label={t("Disposed")} value={<CountUp value={disposed} />} note={t("Kept as history")} />
            <KpiTile i={6} icon={Wallet} tone="bg-violet-500/15 text-violet-700 dark:text-violet-300"
              label={t("Total asset value")} value={<CountUp value={totalValue} currency={organization.currency} />}
              note={active.length ? t("Average {amount} per asset", { amount: money(totalValue / active.length) }) : t("No assets")} />
          </div>
          </DashboardGroup>

          <DashboardGroup id="attention" title={t("Needs attention")} defaultHidden={hiddenGroups.includes("attention")}
            summary={t("{a} waiting · {b} low stock · {c} expiring", { a: waitingTotal, b: lowStock, c: expiryList.length })}>
            {/* items-start: each card only as tall as its content (no big empty boxes). */}
            <div className="grid items-start gap-6 lg:grid-cols-3">
            <Card className="animate-fade-up" style={{ "--i": 11 } as React.CSSProperties}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardCheck className="size-4 text-primary" /> {t("Waiting for approval")}
                </CardTitle>
                <CardDescription>
                  {waitingTotal ? t("{n} requests are waiting for someone", { n: waitingTotal }) : t("Nothing is waiting.")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {/* Only the kinds that have something waiting (a list of zeros is just noise). */}
                {/* Nothing waiting: the description above already says so. */}
                {waitingTotal === 0 ? null : (
                <ul className="grid gap-1">
                  {waiting.filter((w) => w.count > 0).map((w) => (
                    <li key={w.label}>
                      <Link href={w.href} className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                        <span className={cn(!w.count && "text-muted-foreground")}>{w.label}</span>
                        <span className={cn("min-w-7 rounded-full px-2 py-0.5 text-center text-xs font-semibold tabular-nums",
                          w.count ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                          {w.count}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                )}
              </CardContent>
            </Card>
            <Card className="animate-fade-up" style={{ "--i": 10 } as React.CSSProperties}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PackageX className={cn("size-4", lowStock ? "text-destructive" : "text-emerald-600 dark:text-emerald-400")} />
                  {t("Low stock alert")}
                </CardTitle>
                <CardDescription>
                  {stock.length === 0 ? t("No category has a minimum yet.")
                    : lowStock ? t("{n} categories have fewer available than their minimum", { n: lowStock })
                    : t("Every category has enough available")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {stock.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("Set a \"Minimum available\" on a category (e.g. Laptop = 5) to be warned when the store runs low.")}{" "}
                    {can(role, "manageMasterData") && (
                      <Link href="/master-data/categories" className="text-primary hover:underline">{t("Asset categories")}</Link>
                    )}
                  </p>
                ) : (
                  <ul className="grid gap-3">
                    {stock.slice(0, 5).map((c) => {
                      const short = c.available < c.minimum;
                      return (
                        <li key={c.id}>
                          <DashboardLink href={dashboardHref({ category: c.id })} className="grid gap-1 rounded-md hover:bg-accent/50">
                            <span className="flex items-baseline justify-between gap-2 text-sm">
                              <span className="font-medium">{c.name}</span>
                              <span className={cn("tabular-nums", short ? "font-semibold text-destructive" : "text-muted-foreground")}>
                                {t("{a} available · min. {b}", { a: c.available, b: c.minimum })}
                              </span>
                            </span>
                            {/* Bar: available compared with the minimum (full = minimum reached). */}
                            <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                              <span className={cn("animate-grow-x block h-full rounded-full", short ? "bg-destructive" : "bg-emerald-500")}
                                style={{ width: `${c.minimum ? Math.min(100, (c.available / c.minimum) * 100) : 100}%` }} />
                            </span>
                          </DashboardLink>
                        </li>
                      );
                    })}
                    {stock.length > 5 && <li className="text-sm text-muted-foreground">{t("and {n} more…", { n: stock.length - 5 })}</li>}
                  </ul>
                )}
              </CardContent>
            </Card>
            {expiry && (
              <Card className="animate-fade-up" style={{ "--i": 17 } as React.CSSProperties}>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                  <div className="grid gap-1.5">
                    <CardTitle className="flex items-center gap-2">
                      <CalendarClock className="size-4 text-amber-600 dark:text-amber-400" /> {t("Expiring soon")}
                    </CardTitle>
                    <CardDescription>
                      {t("Warranties, road tax and other dates: {a} coming up, {b} already expired", { a: expiryList.length - expiredCount, b: expiredCount })}
                    </CardDescription>
                  </div>
                  <Link href="/reports/expiry" className="shrink-0 text-sm text-primary hover:underline">{t("Full report")}</Link>
                </CardHeader>
                <CardContent>
                  {expiryList.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("Nothing expires in the next 30 days.")}</p>
                  ) : (
                    <ul className="grid gap-2 text-sm">
                      {/* Row columns: alert, date, days left, what, tag, asset, … (see expiryReport). */}
                      {/* Two short lines per asset: name + date, then tag + what expires. */}
                      {expiryList.slice(0, 5).map(([, date, left, what, tag, name]) => (
                        <li key={`${tag}-${what}`} className="grid gap-0.5">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate font-medium">{name}</span>
                            <span className={cn("shrink-0 text-xs", (left as number) < 0 ? "font-medium text-destructive" : "text-amber-700 dark:text-amber-400")}>
                              {(left as number) < 0 ? t("expired {date}", { date: formatDate(date as string) }) : t("{date} ({n} days)", { date: formatDate(date as string), n: left as number })}
                            </span>
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            <span className="font-mono">{tag}</span> · {t(String(what))}
                          </span>
                        </li>
                      ))}
                      {expiryList.length > 5 && <li className="text-muted-foreground">{t("and {n} more…", { n: expiryList.length - 5 })}</li>}
                    </ul>
                  )}
                </CardContent>
              </Card>
            )}
            </div>
          </DashboardGroup>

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

          <DashboardGroup id="charts" title={t("Charts")} defaultHidden={hiddenGroups.includes("charts")}
            summary={t("Status, departments, purchases and top categories")}>
            <div className="grid gap-6 lg:grid-cols-2">
            <Card className="animate-fade-up" style={{ "--i": 13 } as React.CSSProperties}>
              <CardHeader>
                <CardTitle>{t("Assets by status")}</CardTitle>
                <CardDescription>{t("Share of the assets shown, including disposed")}</CardDescription>
              </CardHeader>
              <CardContent><StatusDoughnut slices={statusSlices} /></CardContent>
            </Card>
            <Card className="animate-fade-up" style={{ "--i": 14 } as React.CSSProperties}>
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
            </div>
            <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <Card className="animate-fade-up" style={{ "--i": 15 } as React.CSSProperties}>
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
            <Card className="animate-fade-up" style={{ "--i": 16 } as React.CSSProperties}>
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
                            {m.to_employee?.full_name ?? t("No holder")}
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label={t("Assets assigned to you")} value={formatNumber(active.length)}
            note={<Link href="/assets" className="underline">{t("See my assets")}</Link>} />
        </div>
      )}
    </DashboardNav>
  );
}

/** "Good morning" / "Good afternoon" / "Good evening" in the company time zone. */
function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: TIME_ZONE }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** A headline number with a coloured icon, a note and (optionally) a percentage bar. */
function KpiTile({ i, icon: Icon, tone, label, value, note, bar, barClass }: {
  /** Position in the row: tile 2 appears a moment after tile 1, and so on. */
  i: number;
  icon: LucideIcon; tone: string; label: string; value: React.ReactNode; note: string; bar?: number; barClass?: string;
}) {
  return (
    <Card className="animate-fade-up gap-3 py-5 transition hover:-translate-y-0.5 hover:shadow-lg"
      style={{ "--i": i } as React.CSSProperties}>
      <CardContent className="grid gap-3">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{label}</span>
          <span className={cn("flex size-9 items-center justify-center rounded-lg", tone)}><Icon className="size-4" /></span>
        </div>
        <span className="text-2xl font-semibold tabular-nums">{value}</span>
        {bar !== undefined && (
          <div className="h-1.5 rounded-full bg-muted" role="img" aria-label={`${bar}%`}>
            <div className={cn("animate-grow-x h-full rounded-full transition-[width] duration-700", barClass)}
              style={{ width: `${bar}%`, "--i": i } as React.CSSProperties} />
          </div>
        )}
        <span className="text-xs text-muted-foreground">{note}</span>
      </CardContent>
    </Card>
  );
}
