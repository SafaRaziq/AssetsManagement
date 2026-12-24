import "server-only";
import { SECTION_LABELS, STATUS_LABELS, holderLabel, type AssetStatus } from "@/lib/assets";
import { DISPOSAL_METHOD_LABELS } from "@/lib/disposal";
import { formatMoney, formatNumber } from "@/lib/format";
import { buildLocationTree, selfAndDescendantIds } from "@/lib/locations";
import { MAINTENANCE_TYPE_LABELS, addDays, todayIso } from "@/lib/maintenance";
import type { CellValue, ReportColumn, ReportFilters, ReportTable } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

/**
 * Builds the report tables (Phase 8). Runs on the server with the USER's own
 * rights: RLS decides what can be read, exactly like on the other pages.
 *
 * How every report works:
 *   1. load the rows it needs (all of them, page by page: see fetchAll)
 *   2. keep the rows that match the filters
 *   3. turn them into columns + rows (+ totals and headline numbers)
 * The counting is done here in TypeScript, which is easy to read and to check,
 * and fast enough for the few thousand assets of one company.
 */

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Context = { supabase: Supabase; organizationId: string; currency: string };

/**
 * Supabase returns at most 1,000 rows per request. This asks again for the next
 * 1,000 until everything is loaded. (The query must have a fixed order.)
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const size = 1000;
  const all: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error(error.message);
    all.push(...(data ?? []));
    if (!data || data.length < size) return all;
  }
}

/**
 * Book value with straight-line depreciation: an asset loses the same amount
 * every month until the end of its category's useful life, then it is worth 0.
 *   cost 4,800, useful life 48 months, 12 months old -> 4,800 x (1 - 12/48) = 3,600
 * No useful life or no purchase date -> we can't depreciate: book value = cost.
 */
export function bookValue(cost: number | null, purchaseDate: string | null, lifeMonths: number | null, on = todayIso()) {
  if (cost === null) return null;
  if (!purchaseDate || !lifeMonths) return cost;
  const [y1, m1] = purchaseDate.split("-").map(Number);
  const [y2, m2] = on.split("-").map(Number);
  const monthsUsed = Math.max(0, (y2 - y1) * 12 + (m2 - m1));
  return Math.round(cost * Math.max(0, 1 - monthsUsed / lifeMonths) * 100) / 100;
}

const sum = (values: (number | null)[]) => values.reduce<number>((total, v) => total + (v ?? 0), 0);

/** All assets with what the reports need, plus the location paths ("HQ Shah Alam › Open office"). */
async function loadAssets({ supabase, organizationId }: Context) {
  const [assets, { data: locations }] = await Promise.all([
    fetchAll((from, to) => supabase.from("assets")
      .select("id, asset_tag, old_tag, name, status, serial_number, purchase_date, purchase_cost, supplier, warranty_expiry, custom_fields, category_id, department_id, location_id, assigned_employee_id, category:asset_categories(name, section, useful_life_months), brand:brands(name), model:models(name), department:departments!assets_organization_id_department_id_fkey(name), held_department:departments!assets_assigned_department_fk(name), holder:employees(staff_no, full_name, job_title, department_id, department:departments(name))")
      .eq("organization_id", organizationId)
      .order("asset_tag")
      .range(from, to)),
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organizationId),
  ]);
  const locationRows = locations ?? [];
  const pathOf = new Map(buildLocationTree(locationRows).map((l) => [l.id, l.path]));
  return { assets, locationRows, pathOf };
}
type LoadedAsset = Awaited<ReturnType<typeof loadAssets>>["assets"][number];

/** The filters every asset-based report shares. Disposed assets only when asked for. */
function assetFilter(filters: ReportFilters, locationRows: { id: string; parent_id: string | null; name: string; address: string | null; is_active: boolean }[]) {
  // A location also includes the rooms inside it.
  const inLocation = filters.location ? selfAndDescendantIds(locationRows, filters.location) : null;
  return (a: LoadedAsset) =>
    (filters.status ? a.status === filters.status : a.status !== "disposed")
    && (!filters.section || a.category?.section === filters.section)
    && (!filters.category || a.category_id === filters.category)
    && (!filters.department || a.department_id === filters.department)
    // "New in year": bought (purchase date) in that year.
    && (!filters.bought || (a.purchase_date?.startsWith(`${filters.bought}-`) ?? false))
    && (!inLocation || (a.location_id !== null && inLocation.has(a.location_id)));
}

// =============================================================================
// The reports
// =============================================================================

export async function buildReport(slug: string, filters: ReportFilters, ctx: Context): Promise<ReportTable | null> {
  switch (slug) {
    case "register": return registerReport(filters, ctx);
    case "by-category": return groupedReport(filters, ctx, "Category", (a) => a.category?.name ?? "—",
      (a) => (a.category?.section ? SECTION_LABELS[a.category.section] : "—"), "Section");
    case "by-department": return groupedReport(filters, ctx, "Department", (a) => a.department?.name ?? "No department");
    case "by-location": return groupedReport(filters, ctx, "Location", (a, pathOf) => (a.location_id ? pathOf.get(a.location_id) ?? "—" : "No location"));
    case "holders": return holdersReport(filters, ctx);
    case "expiry": return expiryReport(filters, ctx);
    case "maintenance": return maintenanceReport(filters, ctx);
    case "disposals": return disposalsReport(filters, ctx);
    default: return null;
  }
}

/** 1. Asset register: one row per asset. */
async function registerReport(filters: ReportFilters, ctx: Context): Promise<ReportTable> {
  const { assets, locationRows, pathOf } = await loadAssets(ctx);
  const list = assets.filter(assetFilter(filters, locationRows));
  const rows = list.map((a) => {
    const value = bookValue(a.purchase_cost, a.purchase_date, a.category?.useful_life_months ?? null);
    return [
      a.asset_tag, a.old_tag, a.name, a.category?.section ? SECTION_LABELS[a.category.section] : null, a.category?.name ?? null,
      [a.brand?.name, a.model?.name].filter(Boolean).join(" ") || null, a.serial_number, STATUS_LABELS[a.status],
      holderLabel(a.holder, a.held_department), a.department?.name ?? null, a.location_id ? pathOf.get(a.location_id) ?? null : null,
      a.purchase_date, a.purchase_cost, a.status === "disposed" ? 0 : value, a.supplier, a.warranty_expiry,
    ];
  });
  const cost = sum(list.map((a) => a.purchase_cost));
  const book = sum(rows.map((r) => r[13] as number | null));
  const columns: ReportColumn[] = [
    { label: "Asset tag", type: "text", width: 11 }, { label: "Old / company tag", type: "text", width: 20 },
    { label: "Name", type: "text", width: 34 }, { label: "Section", type: "text", width: 16 }, { label: "Category", type: "text", width: 18 },
    { label: "Brand / model", type: "text", width: 26 }, { label: "Serial number", type: "text", width: 18 },
    { label: "Status", type: "text", width: 16 }, { label: "Held by", type: "text", width: 26 },
    { label: "Department", type: "text", width: 22 }, { label: "Location", type: "text", width: 26 },
    { label: "Purchase date", type: "date", width: 13 }, { label: "Purchase cost", type: "money", width: 14 },
    { label: "Book value", type: "money", width: 14 }, { label: "Supplier", type: "text", width: 26 },
    { label: "Warranty expiry", type: "date", width: 14 },
  ];
  return {
    columns, rows,
    totals: columns.map((_, i) => (i === 0 ? `${list.length} assets` : i === 12 ? cost : i === 13 ? book : null)),
    summary: [
      { label: filters.bought ? `New assets in ${filters.bought}` : "Assets", value: formatNumber(list.length) },
      { label: "Purchase cost", value: formatMoney(cost, ctx.currency) },
      { label: "Book value today", value: formatMoney(book, ctx.currency) },
      { label: "In use", value: formatNumber(list.filter((a) => a.status === "in_use").length) },
    ],
  };
}

/** 2–4. Count and value per category / department / location, split by status. */
async function groupedReport(
  filters: ReportFilters, ctx: Context, groupLabel: string,
  groupOf: (a: LoadedAsset, pathOf: Map<string, string>) => string,
  extraOf?: (a: LoadedAsset) => string, extraLabel?: string,
): Promise<ReportTable> {
  const { assets, locationRows, pathOf } = await loadAssets(ctx);
  // Grouped reports are about what the company owns NOW: never disposed.
  const list = assets.filter(assetFilter({ ...filters, status: "" }, locationRows));
  const statuses: AssetStatus[] = ["in_use", "available", "under_maintenance", "damaged", "lost"];

  const groups = new Map<string, { extra: string; assets: LoadedAsset[] }>();
  for (const a of list) {
    const key = groupOf(a, pathOf);
    const group = groups.get(key) ?? { extra: extraOf?.(a) ?? "", assets: [] };
    group.assets.push(a);
    groups.set(key, group);
  }
  const rows = [...groups.entries()]
    .sort(([x, gx], [y, gy]) => gx.extra.localeCompare(gy.extra) || x.localeCompare(y))
    .map(([name, g]) => [
      name, ...(extraOf ? [g.extra] : []), g.assets.length,
      ...statuses.map((st) => g.assets.filter((a) => a.status === st).length),
      sum(g.assets.map((a) => a.purchase_cost)),
      sum(g.assets.map((a) => bookValue(a.purchase_cost, a.purchase_date, a.category?.useful_life_months ?? null))),
    ] as CellValue[]);

  const columns: ReportColumn[] = [
    { label: groupLabel, type: "text", width: 30 },
    ...(extraOf ? [{ label: extraLabel ?? "", type: "text" as const, width: 18 }] : []),
    { label: "Assets", type: "number", width: 9 },
    ...statuses.map((st) => ({ label: STATUS_LABELS[st], type: "number" as const, width: 12 })),
    { label: "Purchase cost", type: "money", width: 15 },
    { label: "Book value", type: "money", width: 15 },
  ];
  // Totals: add up every number column.
  const totals = columns.map((c, i) => (i === 0 ? "Total" : c.type === "text" ? null : sum(rows.map((r) => r[i] as number))));
  const cost = sum(list.map((a) => a.purchase_cost));
  return {
    columns, rows, totals,
    summary: [
      { label: `${groupLabel === "Category" ? "Categories" : `${groupLabel}s`} with assets`, value: formatNumber(rows.length) },
      { label: "Assets", value: formatNumber(list.length) },
      { label: "Purchase cost", value: formatMoney(cost, ctx.currency) },
      { label: "Book value today", value: formatMoney(totals.at(-1) as number, ctx.currency) },
    ],
  };
}

/** 5. Who holds what: one row per held asset, grouped by employee. */
async function holdersReport(filters: ReportFilters, ctx: Context): Promise<ReportTable> {
  const { assets } = await loadAssets(ctx);
  const list = assets
    .filter((a) => a.holder && a.status !== "disposed"
      && (!filters.section || a.category?.section === filters.section)
      // Here "department" is the EMPLOYEE's department.
      && (!filters.department || a.holder.department_id === filters.department))
    .sort((x, y) => x.holder!.full_name.localeCompare(y.holder!.full_name) || x.asset_tag.localeCompare(y.asset_tag));
  const rows = list.map((a) => [
    a.holder!.staff_no, a.holder!.full_name, a.holder!.job_title, a.holder!.department?.name ?? null,
    a.asset_tag, a.name, a.category?.name ?? null, a.serial_number, a.purchase_cost,
  ]);
  const people = new Set(list.map((a) => a.assigned_employee_id)).size;
  const cost = sum(list.map((a) => a.purchase_cost));
  return {
    columns: [
      { label: "Staff no.", type: "text", width: 10 }, { label: "Employee", type: "text", width: 28 },
      { label: "Job title", type: "text", width: 26 }, { label: "Department", type: "text", width: 22 },
      { label: "Asset tag", type: "text", width: 11 }, { label: "Asset", type: "text", width: 32 },
      { label: "Category", type: "text", width: 18 }, { label: "Serial number", type: "text", width: 18 },
      { label: "Purchase cost", type: "money", width: 14 },
    ],
    rows,
    totals: [`${people} employees`, null, null, null, `${list.length} assets`, null, null, null, cost],
    summary: [
      { label: "Employees holding assets", value: formatNumber(people) },
      { label: "Assets held", value: formatNumber(list.length) },
      { label: "Purchase cost", value: formatMoney(cost, ctx.currency) },
      { label: "Average per employee", value: formatMoney(people ? cost / people : 0, ctx.currency) },
    ],
  };
}

/**
 * 6. Expiry alerts: the warranty, plus every custom DATE field whose key has
 *    "expiry" in it (e.g. "road_tax_expiry" of cars). Expired or due within N days.
 */
async function expiryReport(filters: ReportFilters, ctx: Context): Promise<ReportTable> {
  const [{ assets, pathOf }, { data: fields }] = await Promise.all([
    loadAssets(ctx),
    ctx.supabase.from("custom_field_definitions").select("category_id, field_key, label")
      .eq("organization_id", ctx.organizationId).eq("field_type", "date").ilike("field_key", "%expiry%"),
  ]);
  const today = todayIso();
  const until = addDays(today, Number(filters.days));
  const daysLeft = (date: string) =>
    Math.round((new Date(`${date}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86_400_000);

  const items: { asset: LoadedAsset; what: string; date: string }[] = [];
  for (const a of assets) {
    if (a.status === "disposed" || (filters.section && a.category?.section !== filters.section)) continue;
    if (a.warranty_expiry) items.push({ asset: a, what: "Warranty", date: a.warranty_expiry });
    const values = (a.custom_fields ?? {}) as Record<string, unknown>;
    for (const f of (fields ?? []).filter((x) => x.category_id === a.category_id)) {
      const v = values[f.field_key];
      if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) items.push({ asset: a, what: f.label, date: v });
    }
  }
  const due = items.filter((i) => i.date <= until).sort((x, y) => x.date.localeCompare(y.date));
  const rows = due.map(({ asset: a, what, date }) => {
    const left = daysLeft(date);
    return [
      left < 0 ? "Expired" : left <= 30 ? "Within 30 days" : "Coming up", date, left, what,
      a.asset_tag, a.name, a.category?.name ?? null, holderLabel(a.holder, a.held_department),
      a.location_id ? pathOf.get(a.location_id) ?? null : null,
    ];
  });
  return {
    columns: [
      { label: "Alert", type: "text", width: 15 }, { label: "Date", type: "date", width: 12 },
      { label: "Days left", type: "number", width: 10 }, { label: "What expires", type: "text", width: 18 },
      { label: "Asset tag", type: "text", width: 11 }, { label: "Asset", type: "text", width: 32 },
      { label: "Category", type: "text", width: 18 }, { label: "Held by", type: "text", width: 26 },
      { label: "Location", type: "text", width: 26 },
    ],
    rows,
    summary: [
      { label: "Already expired", value: formatNumber(rows.filter((r) => (r[2] as number) < 0).length) },
      { label: "Within 30 days", value: formatNumber(rows.filter((r) => (r[2] as number) >= 0 && (r[2] as number) <= 30).length) },
      { label: `Within ${filters.days} days`, value: formatNumber(rows.filter((r) => (r[2] as number) >= 0).length) },
      { label: "Dates checked", value: formatNumber(items.length) },
    ],
  };
}

/** 7. Completed maintenance jobs of one year. */
async function maintenanceReport(filters: ReportFilters, ctx: Context): Promise<ReportTable> {
  const jobs = await fetchAll((from, to) => ctx.supabase.from("maintenance_records")
    .select("id, type, title, vendor, cost, completed_on, asset:assets(asset_tag, name, category:asset_categories(name, section))")
    .eq("organization_id", ctx.organizationId)
    .eq("status", "completed")
    .gte("completed_on", `${filters.year}-01-01`)
    .lte("completed_on", `${filters.year}-12-31`)
    .order("completed_on")
    .order("id")
    .range(from, to));
  const list = jobs.filter((j) => !filters.section || j.asset?.category?.section === filters.section);
  const rows = list.map((j) => [
    j.completed_on, j.asset?.asset_tag ?? null, j.asset?.name ?? null, j.asset?.category?.name ?? null,
    MAINTENANCE_TYPE_LABELS[j.type], j.title, j.vendor, j.cost,
  ]);
  const cost = sum(list.map((j) => j.cost));
  // The asset with the highest total maintenance cost this year.
  const perAsset = new Map<string, number>();
  for (const j of list) if (j.asset) perAsset.set(`${j.asset.asset_tag} ${j.asset.name}`, (perAsset.get(`${j.asset.asset_tag} ${j.asset.name}`) ?? 0) + (j.cost ?? 0));
  const top = [...perAsset.entries()].sort((x, y) => y[1] - x[1])[0];
  return {
    columns: [
      { label: "Finished on", type: "date", width: 12 }, { label: "Asset tag", type: "text", width: 11 },
      { label: "Asset", type: "text", width: 32 }, { label: "Category", type: "text", width: 18 },
      { label: "Type", type: "text", width: 18 }, { label: "Job", type: "text", width: 34 },
      { label: "Vendor", type: "text", width: 28 }, { label: "Cost", type: "money", width: 12 },
    ],
    rows,
    totals: [`${list.length} jobs`, null, null, null, null, null, null, cost],
    summary: [
      { label: `Jobs finished in ${filters.year}`, value: formatNumber(list.length) },
      { label: "Total cost", value: formatMoney(cost, ctx.currency) },
      { label: "Repairs / services", value: `${list.filter((j) => j.type === "repair").length} / ${list.filter((j) => j.type === "scheduled").length}` },
      { label: "Most expensive asset", value: top ? `${top[0].split(" ")[0]} (${formatMoney(top[1], ctx.currency)})` : "—" },
    ],
  };
}

/** 8. Assets disposed of in one year: book value at that day vs money received. */
async function disposalsReport(filters: ReportFilters, ctx: Context): Promise<ReportTable> {
  const done = await fetchAll((from, to) => ctx.supabase.from("disposal_requests")
    .select("id, method, disposed_on, disposal_value, asset:assets(asset_tag, name, purchase_cost, purchase_date, category:asset_categories(name, section, useful_life_months))")
    .eq("organization_id", ctx.organizationId)
    .eq("status", "completed")
    .gte("disposed_on", `${filters.year}-01-01`)
    .lte("disposed_on", `${filters.year}-12-31`)
    .order("disposed_on")
    .order("id")
    .range(from, to));
  const list = done.filter((d) => !filters.section || d.asset?.category?.section === filters.section);
  const rows = list.map((d) => {
    const book = bookValue(d.asset?.purchase_cost ?? null, d.asset?.purchase_date ?? null,
      d.asset?.category?.useful_life_months ?? null, d.disposed_on ?? undefined);
    const received = d.disposal_value ?? 0;
    return [
      d.disposed_on, d.asset?.asset_tag ?? null, d.asset?.name ?? null, d.asset?.category?.name ?? null,
      DISPOSAL_METHOD_LABELS[d.method], d.asset?.purchase_cost ?? null, book, received,
      book === null ? null : Math.round((received - book) * 100) / 100,
    ];
  });
  const received = sum(rows.map((r) => r[7] as number));
  const result = sum(rows.map((r) => r[8] as number | null));
  return {
    columns: [
      { label: "Disposed on", type: "date", width: 12 }, { label: "Asset tag", type: "text", width: 11 },
      { label: "Asset", type: "text", width: 32 }, { label: "Category", type: "text", width: 18 },
      { label: "Method", type: "text", width: 18 }, { label: "Purchase cost", type: "money", width: 14 },
      { label: "Book value then", type: "money", width: 15 }, { label: "Received", type: "money", width: 12 },
      { label: "Gain / loss", type: "money", width: 12 },
    ],
    rows,
    totals: [`${list.length} assets`, null, null, null, null, sum(rows.map((r) => r[5] as number | null)),
      sum(rows.map((r) => r[6] as number | null)), received, result],
    summary: [
      { label: `Disposed in ${filters.year}`, value: formatNumber(list.length) },
      { label: "Money received", value: formatMoney(received, ctx.currency) },
      { label: "Gain / loss vs book value", value: formatMoney(result, ctx.currency) },
      { label: "Sold", value: formatNumber(list.filter((d) => d.method === "sold").length) },
    ],
  };
}

/** Choices for the filter drop-downs. */
export async function loadFilterOptions({ supabase, organizationId }: Context) {
  const [{ data: categories }, { data: departments }, { data: locations }, { data: oldest }] = await Promise.all([
    supabase.from("asset_categories").select("id, name, section").eq("organization_id", organizationId).order("name"),
    supabase.from("departments").select("id, name").eq("organization_id", organizationId).order("name"),
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organizationId),
    // The oldest purchase date: the "New in year" filter lists every year from then until now.
    supabase.from("assets").select("purchase_date").eq("organization_id", organizationId)
      .not("purchase_date", "is", null).order("purchase_date").limit(1).maybeSingle(),
  ]);
  const newest = new Date().getFullYear();
  const first = oldest?.purchase_date ? Math.min(Number(oldest.purchase_date.slice(0, 4)), newest) : newest;
  return {
    purchaseYears: Array.from({ length: newest - first + 1 }, (_, i) => String(newest - i)),
    categories: categories ?? [],
    departments: departments ?? [],
    locations: buildLocationTree(locations ?? []).map((l) => ({ id: l.id, name: l.path })),
  };
}
