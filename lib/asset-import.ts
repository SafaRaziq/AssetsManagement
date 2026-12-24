import "server-only";
import { readSheet } from "read-excel-file/node";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildLocationTree } from "@/lib/locations";
import type { Database, TablesInsert } from "@/lib/supabase/database.types";

/**
 * Bulk import (Phase 9): many assets at once from an Excel (.xlsx) or CSV file.
 *
 * How it works (page /assets/import):
 *   1. Download the template (route /assets/import/template): the columns below,
 *      two example rows and, in Excel, a "Lists" sheet with the names you may use.
 *   2. Upload the filled file -> "Check file": every row is read and checked
 *      (checkRows); nothing is saved yet. The page shows each row with its problems.
 *   3. "Import": the file is read and checked AGAIN on the server (never trust
 *      the browser), then all good rows are saved in ONE insert (all or nothing);
 *      rows with a holder are then handed out with relocate_asset(), the same
 *      function as "Relocate", so they also appear in the movement history.
 * Names in the file (category, brand, model, room, department, staff no.) must
 * already exist in Master data: the import never creates master data by itself.
 */

/** The columns of the template, in order. `key` is used in the code, `label` in the file. */
export const IMPORT_COLUMNS = [
  { key: "name", label: "Name", required: true, help: "e.g. Dell Latitude 5440" },
  { key: "category", label: "Category", required: true, help: "A category from Master data, e.g. Laptop" },
  { key: "brand", label: "Brand", required: false, help: "Must be used in the category's section" },
  { key: "model", label: "Model", required: false, help: "A model of that brand (needs a brand)" },
  { key: "serial", label: "Serial number", required: false, help: "Must not exist yet" },
  { key: "oldTag", label: "Old tag", required: false, help: "Old / company tag, must not exist yet" },
  { key: "holder", label: "Held by", required: false, help: "Staff no. (EMP-011) or a department; empty = nobody" },
  { key: "location", label: "Location", required: false, help: "A room, e.g. IT Store" },
  { key: "department", label: "Department", required: false, help: "Charged to: name or code, e.g. IT" },
  { key: "status", label: "Status", required: false, help: "Available, Damaged or Lost (held = In use)" },
  { key: "purchaseDate", label: "Purchase date", required: false, help: "YYYY-MM-DD or DD/MM/YYYY" },
  { key: "purchaseCost", label: "Purchase cost", required: false, help: "A number, e.g. 3890.00" },
  { key: "supplier", label: "Supplier", required: false, help: "" },
  { key: "warrantyExpiry", label: "Warranty expiry", required: false, help: "YYYY-MM-DD or DD/MM/YYYY" },
  { key: "requestable", label: "Open for requests", required: false, help: "Yes or No (empty = No)" },
  { key: "notes", label: "Notes", required: false, help: "" },
] as const;

export type ImportKey = (typeof IMPORT_COLUMNS)[number]["key"];

/** At most this many rows per file (bigger files: split them). */
export const MAX_IMPORT_ROWS = 500;
/** Biggest file accepted (a 500-row file is far smaller). */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

/**
 * A message for the page, translated THERE with t(text, vars) (lib/i18n), so the
 * Malay page shows Malay problems. The {placeholders} in text are filled from vars.
 */
export type ImportMessage = { text: string; vars?: Record<string, string | number> };
const msg = (text: string, vars?: ImportMessage["vars"]): ImportMessage => ({ text, vars });

/** One checked row, as the page shows it. */
export type CheckedRow = {
  /** Line number in the file (the header is line 1). */
  line: number;
  /** What was in the file, as text (to show in the preview). */
  values: Record<ImportKey, string>;
  errors: ImportMessage[];
  /** Not wrong, but worth knowing (e.g. extra fields left empty). */
  warnings: ImportMessage[];
};

/** What the database needs for one good row. */
export type ReadyRow = {
  line: number;
  insert: TablesInsert<"assets">;
  holder: { employeeId: string | null; departmentId: string | null } | null;
};

// ---------------------------------------------------------------------------
// 1. Reading the file
// ---------------------------------------------------------------------------

type Cell = string | number | boolean | Date | null;

/** Reads the first sheet of an .xlsx file, or a .csv file, as rows of cells. */
export async function readImportFile(file: File): Promise<Cell[][]> {
  const bytes = Buffer.from(await file.arrayBuffer());
  if (file.name.toLowerCase().endsWith(".csv")) return parseCsv(bytes.toString("utf8"));
  return (await readSheet(bytes)) as Cell[][];
}

/**
 * A small CSV reader: commas between fields, "quotes" around a field that holds
 * commas or line breaks, "" inside quotes = one quote. A leading BOM is ignored.
 * Semicolons are accepted too (Excel in some countries saves CSV with ;).
 */
export function parseCsv(text: string): Cell[][] {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: Cell[][] = [];
  let row: Cell[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
  return rows;
}

// ---------------------------------------------------------------------------
// 2. What the names in the file may point to (loaded once per check)
// ---------------------------------------------------------------------------

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export type Lookups = Awaited<ReturnType<typeof loadLookups>>;

export async function loadLookups(supabase: SupabaseClient<Database>, organizationId: string) {
  const [cats, brands, models, locations, departments, employees, fields, existing] = await Promise.all([
    supabase.from("asset_categories").select("id, name, section, is_active").eq("organization_id", organizationId),
    supabase.from("brands").select("id, name, sections, is_active").eq("organization_id", organizationId),
    supabase.from("models").select("id, name, brand_id, is_active").eq("organization_id", organizationId),
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organizationId),
    supabase.from("departments").select("id, name, code, is_active").eq("organization_id", organizationId),
    supabase.from("employees").select("id, staff_no, full_name, is_active").eq("organization_id", organizationId),
    supabase.from("custom_field_definitions").select("category_id, label, is_required, is_active").eq("organization_id", organizationId),
    // Serial numbers and old tags already in the register (they must not repeat).
    supabase.from("assets").select("serial_number, old_tag").eq("organization_id", organizationId).limit(10000),
  ]);

  // Required extra fields per category id (they cannot come from the file).
  const requiredFields = new Map<string, string[]>();
  for (const f of fields.data ?? []) {
    if (f.is_required && f.is_active) requiredFields.set(f.category_id, [...(requiredFields.get(f.category_id) ?? []), f.label]);
  }

  const tree = buildLocationTree(locations.data ?? []);
  // A room can be found by its full path ("HQ Shah Alam › IT Store") or by its own name if that is unique.
  const roomsByName = new Map<string, typeof tree>();
  for (const l of tree) roomsByName.set(norm(l.name), [...(roomsByName.get(norm(l.name)) ?? []), l]);

  return {
    categories: new Map((cats.data ?? []).map((c) => [norm(c.name), c])),
    brands: new Map((brands.data ?? []).map((b) => [norm(b.name), b])),
    models: models.data ?? [],
    locationsByPath: new Map(tree.map((l) => [norm(l.path), l])),
    roomsByName,
    // A department can be written as its name or its code ("Information Technology" or "IT").
    departments: new Map((departments.data ?? []).flatMap((d) => [
      [norm(d.name), d] as const, ...(d.code ? [[norm(d.code), d] as const] : []),
    ])),
    employees: new Map((employees.data ?? []).filter((e) => e.staff_no).map((e) => [norm(e.staff_no!), e])),
    requiredFields,
    serials: new Set((existing.data ?? []).map((a) => a.serial_number).filter(Boolean).map((s) => norm(s!))),
    oldTags: new Set((existing.data ?? []).map((a) => a.old_tag).filter(Boolean).map((s) => norm(s!))),
  };
}

// ---------------------------------------------------------------------------
// 3. Checking every row
// ---------------------------------------------------------------------------

/** A cell as plain text (Excel dates become YYYY-MM-DD). */
function cellText(cell: Cell | undefined): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  if (typeof cell === "boolean") return cell ? "Yes" : "No";
  return String(cell).trim();
}

/** "2026-11-25", "25/11/2026" or "25-11-2026" -> "2026-11-25"; null when it is not a real date. */
function toIsoDate(text: string): string | null {
  let y: number, m: number, d: number;
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const dmy = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (dmy) [d, m, y] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  // new Date() quietly turns 31/02 into 3 March: check that nothing moved.
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

/**
 * Checks all rows of a file. Returns what the page shows (checked) and what can
 * be saved (ready; only rows without errors). The first row must be the header.
 */
export function checkRows(data: Cell[][], lookups: Lookups, organizationId: string) {
  // Find each column by its header text (order does not matter; "Name *" = "name").
  const header = (data[0] ?? []).map((h) => norm(cellText(h).replace(/\*/g, "")));
  const index = Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, header.indexOf(norm(c.label))])) as Record<ImportKey, number>;
  const missing = IMPORT_COLUMNS.filter((c) => c.required && index[c.key] < 0).map((c) => c.label);
  if (missing.length > 0) {
    return { fileError: msg('The file has no column "{columns}". Use the template (first row = column names).', { columns: missing.join('", "') }), checked: [], ready: [] };
  }

  // Skip completely empty lines (e.g. at the end of the sheet).
  const body = data.slice(1).map((cells, i) => ({ cells, line: i + 2 })).filter((r) => r.cells.some((c) => cellText(c) !== ""));
  if (body.length === 0) return { fileError: msg("The file has no rows under the column names."), checked: [], ready: [] };
  if (body.length > MAX_IMPORT_ROWS) {
    return { fileError: msg("The file has {n} rows; at most {max} at a time. Split it into smaller files.", { n: body.length, max: MAX_IMPORT_ROWS }), checked: [], ready: [] };
  }

  const seenSerials = new Set<string>();
  const seenOldTags = new Set<string>();
  const checked: CheckedRow[] = [];
  const ready: ReadyRow[] = [];

  for (const { cells, line } of body) {
    const v = Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, index[c.key] >= 0 ? cellText(cells[index[c.key]]) : ""])) as Record<ImportKey, string>;
    const errors: ImportMessage[] = [];
    const warnings: ImportMessage[] = [];

    // Name + category (required)
    if (!v.name) errors.push(msg("Name is empty."));
    else if (v.name.length > 200) errors.push(msg("Name is longer than 200 characters."));
    const category = v.category ? lookups.categories.get(norm(v.category)) : undefined;
    if (!v.category) errors.push(msg("Category is empty."));
    else if (!category) errors.push(msg('Unknown category "{value}".', { value: v.category }));
    else if (!category.is_active) errors.push(msg('Category "{value}" is switched off.', { value: category.name }));

    // Brand + model
    const brand = v.brand ? lookups.brands.get(norm(v.brand)) : undefined;
    if (v.brand && !brand) errors.push(msg('Unknown brand "{value}" (add it in Master data first).', { value: v.brand }));
    if (brand && category && !brand.sections.includes(category.section)) errors.push(msg('Brand "{brand}" is not used for {category}.', { brand: brand.name, category: category.name }));
    const model = v.model && brand ? lookups.models.find((m) => m.brand_id === brand.id && norm(m.name) === norm(v.model)) : undefined;
    if (v.model && !v.brand) errors.push(msg("A model needs a brand."));
    else if (v.model && brand && !model) errors.push(msg('"{model}" is not a model of {brand}.', { model: v.model, brand: brand.name }));

    // Serial number / old tag: must not exist yet, nor repeat in the file
    for (const [value, existing, seen, what] of [
      [v.serial, lookups.serials, seenSerials, "Serial number"],
      [v.oldTag, lookups.oldTags, seenOldTags, "Old tag"],
    ] as const) {
      if (!value) continue;
      if (existing.has(norm(value))) errors.push(msg(what === "Serial number" ? 'Serial number "{value}" is already in the register.' : 'Old tag "{value}" is already in the register.', { value }));
      else if (seen.has(norm(value))) errors.push(msg(what === "Serial number" ? 'Serial number "{value}" appears twice in the file.' : 'Old tag "{value}" appears twice in the file.', { value }));
      seen.add(norm(value));
    }

    // Holder: a staff number, or a department (name or code)
    let holder: ReadyRow["holder"] = null;
    if (v.holder) {
      const person = lookups.employees.get(norm(v.holder));
      const dept = lookups.departments.get(norm(v.holder));
      if (person) holder = person.is_active ? { employeeId: person.id, departmentId: null } : (errors.push(msg("{value} has left (inactive).", { value: person.staff_no ?? v.holder })), null);
      else if (dept) holder = { employeeId: null, departmentId: dept.id };
      else errors.push(msg('"Held by" {value}: no staff no. or department with that name.', { value: v.holder }));
    }

    // Location (room)
    let locationId: string | null = null;
    if (v.location) {
      const byPath = lookups.locationsByPath.get(norm(v.location.replace(/\s*[>›]\s*/g, " › ")));
      const byName = lookups.roomsByName.get(norm(v.location)) ?? [];
      if (byPath) locationId = byPath.id;
      else if (byName.length === 1) locationId = byName[0].id;
      else if (byName.length > 1) errors.push(msg('Several places are called "{value}": write the full path, e.g. {example}.', { value: v.location, example: byName[0].path }));
      else errors.push(msg('Unknown location "{value}".', { value: v.location }));
    }

    // Department (charged to)
    const department = v.department ? lookups.departments.get(norm(v.department)) : undefined;
    if (v.department && !department) errors.push(msg('Unknown department "{value}".', { value: v.department }));

    // Status: nobody holds it -> Available / Damaged / Lost; someone holds it -> In use.
    const statusText = norm(v.status);
    let status: "available" | "damaged" | "lost" = "available";
    if (statusText === "damaged") status = "damaged";
    else if (statusText === "lost") status = "lost";
    else if (statusText !== "" && statusText !== "available" && statusText !== "in use") {
      errors.push(msg('Status "{value}" is not allowed here: use Available, Damaged or Lost.', { value: v.status }));
    }
    if (statusText === "in use" && !holder) errors.push(msg('"In use" needs someone in "Held by".'));
    if (holder && (status === "damaged" || status === "lost")) errors.push(msg(status === "damaged" ? 'A held asset is In use: leave "Held by" empty for damaged assets.' : 'A held asset is In use: leave "Held by" empty for lost assets.'));

    // Dates and money
    const purchaseDate = v.purchaseDate ? toIsoDate(v.purchaseDate) : null;
    if (v.purchaseDate && !purchaseDate) errors.push(msg('Purchase date "{value}" is not a date (use YYYY-MM-DD).', { value: v.purchaseDate }));
    const warrantyExpiry = v.warrantyExpiry ? toIsoDate(v.warrantyExpiry) : null;
    if (v.warrantyExpiry && !warrantyExpiry) errors.push(msg('Warranty expiry "{value}" is not a date (use YYYY-MM-DD).', { value: v.warrantyExpiry }));
    if (purchaseDate && warrantyExpiry && warrantyExpiry < purchaseDate) errors.push(msg("Warranty expiry is before the purchase date."));
    const costText = v.purchaseCost.replace(/^(rm|myr)\s*/i, "").replace(/,/g, "");
    const cost = costText === "" ? null : Number(costText);
    if (cost !== null && (!Number.isFinite(cost) || cost < 0)) errors.push(msg('Purchase cost "{value}" is not a number.', { value: v.purchaseCost }));

    // Open for requests
    const yes = ["yes", "y", "ya", "true", "1"].includes(norm(v.requestable));
    if (v.requestable && !yes && !["no", "n", "tidak", "false", "0"].includes(norm(v.requestable))) {
      errors.push(msg('"Open for requests" must be Yes or No.'));
    }
    if (yes && holder) warnings.push(msg("Held assets are not shown for requests until they come back."));

    // Required extra fields cannot come from the file: fill them later on the Edit page.
    const required = category ? lookups.requiredFields.get(category.id) : undefined;
    if (required?.length) warnings.push(msg("Fill in later on the Edit page: {fields}.", { fields: required.join(", ") }));

    checked.push({ line, values: v, errors, warnings });
    if (errors.length === 0 && category) {
      ready.push({
        line,
        holder,
        // asset_tag is filled in by the database (generate_asset_tag), like on the New asset form.
        insert: {
          organization_id: organizationId,
          name: v.name,
          category_id: category.id,
          brand_id: brand?.id ?? null,
          model_id: model?.id ?? null,
          serial_number: v.serial || null,
          old_tag: v.oldTag || null,
          location_id: locationId,
          department_id: department?.id ?? null,
          status,
          purchase_date: purchaseDate,
          purchase_cost: cost,
          supplier: v.supplier || null,
          warranty_expiry: warrantyExpiry,
          requestable: yes,
          notes: v.notes || null,
          custom_fields: {},
        } as TablesInsert<"assets">,
      });
    }
  }
  return { fileError: null, checked, ready };
}
