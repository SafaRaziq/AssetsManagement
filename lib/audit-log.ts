import "server-only";
import { TIME_ZONE } from "@/lib/config";
import { formatDateTime } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/permissions";
import type { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import type { OrgRole } from "@/lib/types";
import { isUuid } from "@/lib/utils";

/**
 * Audit log (Phase 10): helpers shared by the page /settings/audit-log, its
 * export and the "Change history" card on the asset page.
 *
 * The lines themselves are written by the database (trigger audit_row_change(),
 * migration 20261223150000_audit_log.sql). This file only READS them and turns
 * them into words people understand: "Status: In use → Damaged".
 */

export type AuditRow = Tables<"audit_log">;
type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Lines per page on /settings/audit-log. */
export const AUDIT_PAGE_SIZE = 50;

/** What the database table is called in plain words. */
export const TABLE_LABELS: Record<string, string> = {
  organizations: "Company settings",
  organization_members: "User access",
  invitations: "Invitation",
  role_requests: "Role request",
  departments: "Department",
  locations: "Location",
  asset_categories: "Category",
  custom_field_definitions: "Custom field",
  brands: "Brand",
  models: "Model",
  employees: "Employee",
  assets: "Asset",
  maintenance_records: "Maintenance job",
  maintenance_photos: "Maintenance photo",
  disposal_requests: "Disposal",
  asset_requests: "Asset request",
  asset_returns: "Asset return",
  item_requests: "Replacement / upgrade",
};

/** The "Area" filter: groups of tables. */
export const AUDIT_AREAS = [
  { value: "assets", label: "Assets", tables: ["assets"] },
  { value: "people", label: "Employees", tables: ["employees"] },
  { value: "workflows", label: "Requests & disposals", tables: ["asset_requests", "asset_returns", "item_requests", "disposal_requests"] },
  { value: "maintenance", label: "Maintenance", tables: ["maintenance_records", "maintenance_photos"] },
  { value: "master", label: "Master data", tables: ["departments", "locations", "asset_categories", "custom_field_definitions", "brands", "models"] },
  { value: "users", label: "Users & company", tables: ["organizations", "organization_members", "invitations", "role_requests"] },
] as const;

export const ACTION_LABELS: Record<string, string> = { insert: "Created", update: "Changed", delete: "Deleted" };
export const ACTION_STYLES: Record<string, string> = {
  insert: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  update: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  delete: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

/** Column names in plain words. Anything missing is shown as "Some field" from "some_field". */
const FIELD_LABELS: Record<string, string> = {
  asset_tag: "Asset tag", old_tag: "Old tag", name: "Name", category_id: "Category", department_id: "Department",
  location_id: "Location", parent_id: "Inside", status: "Status", purchase_date: "Purchase date",
  purchase_cost: "Purchase cost", supplier: "Supplier", warranty_expiry: "Warranty until", serial_number: "Serial number",
  photo_path: "Photo", notes: "Notes", custom_fields: "Extra fields", brand_id: "Brand", model_id: "Model",
  assigned_employee_id: "Holder", assigned_department_id: "Held by department", requestable: "Open for asset requests", full_name: "Full name", staff_no: "Staff no.",
  email: "E-mail", phone: "Phone", job_title: "Job title", user_id: "User", is_active: "Active", role: "Role",
  asset_id: "Asset", employee_id: "Employee", requested_by: "Requested by", reviewed_by: "Reviewed by",
  reviewed_at: "Reviewed at", review_notes: "Review notes", cancelled_by: "Cancelled by", completed_by: "Completed by",
  reason: "Reason", details: "Details", method: "Method", estimated_value: "Estimated value", disposed_on: "Disposed on",
  disposal_value: "Disposal value", disposal_notes: "Disposal notes", type: "Type", title: "Title",
  description: "Description", vendor: "Vendor", cost: "Cost", scheduled_date: "Planned date", started_on: "Started on",
  completed_on: "Completed on", next_due_date: "Next due", maintenance_id: "Maintenance job", stage: "Stage", path: "File",
  useful_life_months: "Useful life (months)", min_available: "Minimum available", section: "Asset group",
  sections: "Asset groups", logo_path: "Logo", code: "Code", address: "Address", head_user_id: "Head",
  field_key: "Key", label: "Label", field_type: "Field type", options: "Options", is_required: "Required",
  sort_order: "Order", brand_color: "Brand colour", currency: "Currency", asset_tag_prefix: "Asset tag prefix",
  slug: "Short name", invited_by: "Invited by", expires_at: "Expires", accepted_at: "Accepted at", accepted_by: "Accepted by",
  role_before: "Role before", requested_role: "Requested role", decided_by: "Decided by", decided_at: "Decided at",
  decision_note: "Decision note", kind: "Kind", request_no: "Request no.", reasons: "Reasons", reason_other: "Other reason",
  items: "Items", problem: "Problem", fulfil_method: "Fulfilled by", new_serial: "New serial number",
  old_item_action: "Old item", compatibility_checked: "Compatibility checked", remarks: "Remarks",
};

export function fieldLabel(key: string) {
  return FIELD_LABELS[key] ?? key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** Fields that hold the id of another row: shown as that row's name instead of a long code. */
const ID_FIELDS = new Set([
  "category_id", "department_id", "location_id", "parent_id", "brand_id", "model_id", "assigned_employee_id",
  "assigned_department_id", "employee_id", "asset_id", "maintenance_id", "user_id", "head_user_id", "requested_by", "reviewed_by",
  "cancelled_by", "completed_by", "invited_by", "accepted_by", "decided_by",
]);

/**
 * Look up the names behind the ids in these lines (department, room, holder,
 * user ...). One query per kind of row, only for the ids on the screen.
 */
export async function resolveNames(supabase: Supabase, rows: AuditRow[]): Promise<Map<string, string>> {
  const ids = new Set<string>();
  for (const row of rows) {
    for (const values of [row.old_values, row.new_values]) {
      if (!values || typeof values !== "object" || Array.isArray(values)) continue;
      for (const [key, value] of Object.entries(values)) {
        if (ID_FIELDS.has(key) && isUuid(value)) ids.add(value);
      }
    }
  }
  const names = new Map<string, string>();
  if (!ids.size) return names;
  const list = [...ids];
  const [deps, locs, cats, brands, models, emps, assets, jobs, people] = await Promise.all([
    supabase.from("departments").select("id, name").in("id", list),
    supabase.from("locations").select("id, name").in("id", list),
    supabase.from("asset_categories").select("id, name").in("id", list),
    supabase.from("brands").select("id, name").in("id", list),
    supabase.from("models").select("id, name").in("id", list),
    supabase.from("employees").select("id, full_name, staff_no").in("id", list),
    supabase.from("assets").select("id, asset_tag, name").in("id", list),
    supabase.from("maintenance_records").select("id, title").in("id", list),
    supabase.from("profiles").select("id, full_name, email").in("id", list),
  ]);
  for (const r of [...(deps.data ?? []), ...(locs.data ?? []), ...(cats.data ?? []), ...(brands.data ?? []), ...(models.data ?? [])]) {
    names.set(r.id, r.name);
  }
  for (const r of emps.data ?? []) names.set(r.id, r.staff_no ? `${r.full_name} (${r.staff_no})` : r.full_name);
  for (const r of assets.data ?? []) names.set(r.id, `${r.asset_tag} · ${r.name}`);
  for (const r of jobs.data ?? []) names.set(r.id, r.title);
  for (const r of people.data ?? []) names.set(r.id, r.full_name || r.email || "Unknown user");
  return names;
}

/** One value in plain words: "Yes", "In use", a name instead of an id, "(empty)". */
export function formatValue(key: string, value: unknown, names: Map<string, string>): string {
  if (value === null || value === undefined || value === "") return "(empty)";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return value.toLocaleString("en-MY");
  if (typeof value === "string") {
    if (ID_FIELDS.has(key)) return names.get(value) ?? "(deleted or not visible)";
    if (key === "role" || key === "role_before" || key === "requested_role") return ROLE_LABELS[value as OrgRole] ?? value;
    if (/_at$/.test(key)) return formatDateTime(value);
    if (/^[a-z]+(_[a-z]+)*$/.test(value) && key !== "name" && key !== "email") {
      // Database words such as in_use or under_maintenance -> "In use".
      return value.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
    }
    return value;
  }
  if (Array.isArray(value)) return value.length ? value.map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v))).join(", ") : "(empty)";
  return JSON.stringify(value);
}

/** The fields of one line as rows of [label, old, new] (old or new may be undefined). */
export function changeList(row: AuditRow, names: Map<string, string>) {
  const asObject = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const before = asObject(row.old_values);
  const after = asObject(row.new_values);
  const keys = [...new Set([...Object.keys(after), ...Object.keys(before)])];
  const list = keys.map((key) => ({
    key,
    label: fieldLabel(key),
    before: key in before ? formatValue(key, before[key], names) : undefined,
    after: key in after ? formatValue(key, after[key], names) : undefined,
  }));
  // A created / deleted row: leave out the empty fields (only an update needs "(empty) → value").
  return row.action === "update" ? list : list.filter((c) => (c.after ?? c.before) !== "(empty)");
}

/** "Aina (ICT Officer)" or "System" (a script / the database itself). */
export function actorText(row: Pick<AuditRow, "actor_name" | "actor_role">) {
  if (!row.actor_name) return "System";
  const role = row.actor_role ? ROLE_LABELS[row.actor_role as OrgRole] : null;
  return role ? `${row.actor_name} (${role})` : row.actor_name;
}

// ---------------------------------------------------------------------------
// Filters (in the URL, so a filtered view can be shared or exported)
// ---------------------------------------------------------------------------
export type AuditFilters = {
  from: string; // yyyy-mm-dd
  to: string;
  who: string; // a user id, "system" or ""
  area: string;
  action: string;
  q: string;
  asset: string; // asset id (from the asset page's "See all")
};

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function parseAuditFilters(params: Record<string, string | string[] | undefined>): AuditFilters {
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  return {
    from: isDate(one("from")) ? one("from") : "",
    to: isDate(one("to")) ? one("to") : "",
    who: one("who") === "system" || isUuid(one("who")) ? one("who") : "",
    area: AUDIT_AREAS.some((a) => a.value === one("area")) ? one("area") : "",
    action: one("action") in ACTION_LABELS ? one("action") : "",
    q: one("q").trim().slice(0, 100),
    asset: isUuid(one("asset")) ? one("asset") : "",
  };
}

/** "+08:00" for the company time zone, so a day starts at local midnight. */
function zoneOffset(date: string) {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, timeZoneName: "longOffset" })
    .formatToParts(new Date(`${date}T12:00:00Z`)).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  return part === "GMT" ? "+00:00" : part.replace("GMT", "");
}

/** The audit_log query with the filters applied (the caller adds order and range). */
export function auditQuery(supabase: Supabase, organizationId: string, f: AuditFilters, count = false) {
  let q = supabase.from("audit_log").select("*", count ? { count: "exact" } : undefined).eq("organization_id", organizationId);
  if (f.from) q = q.gte("occurred_at", `${f.from}T00:00:00${zoneOffset(f.from)}`);
  if (f.to) q = q.lte("occurred_at", `${f.to}T23:59:59.999${zoneOffset(f.to)}`);
  if (f.who === "system") q = q.is("actor_id", null);
  else if (f.who) q = q.eq("actor_id", f.who);
  if (f.area) q = q.in("table_name", [...(AUDIT_AREAS.find((a) => a.value === f.area)?.tables ?? [])]);
  if (f.action) q = q.eq("action", f.action);
  // Commas and brackets would break the filter syntax: keep letters, digits, spaces and - _ .
  const words = f.q.replace(/[^\p{L}\p{N}\s\-_.]/gu, " ").trim();
  if (words) q = q.or(`record_label.ilike.%${words}%,actor_name.ilike.%${words}%`);
  if (f.asset) q = q.eq("asset_id", f.asset);
  return q;
}
