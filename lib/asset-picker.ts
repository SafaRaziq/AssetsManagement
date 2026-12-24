import { holderLabel, type AssetSection, type AssetStatus } from "@/lib/assets";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Data for the searchable asset picker (components/assets/asset-picker.tsx),
 * used by the Maintenance, Relocate and Disposal forms.
 *
 * The page (server) loads the assets once with fetchPickerAssets(); the picker
 * (browser) then filters them by category and by what you type, without asking
 * the server again. A few hundred or a few thousand assets are no problem.
 */
export type PickerAsset = {
  id: string;
  tag: string;
  name: string;
  oldTag: string | null;
  serial: string | null;
  /** Who holds it: "Aiman" or "Administration (shared)", null = nobody. */
  holder: string | null;
  categoryId: string;
  categoryName: string;
  status: AssetStatus;
  locationId: string | null;
  employeeId: string | null;
  /** The department that holds it (shared asset), if any. */
  departmentId: string | null;
};

type Options = {
  /** Only assets of this menu section (e.g. "it" on IT assets → Relocate). */
  section?: AssetSection;
  /** Leave out assets with these statuses (normally "disposed"). */
  excludeStatuses?: AssetStatus[];
};

/** Load the assets for a picker (runs on the server, with the user's own rights). */
export async function fetchPickerAssets(
  supabase: Supabase,
  organizationId: string,
  { section, excludeStatuses = ["disposed"] }: Options = {},
): Promise<PickerAsset[]> {
  let query = supabase
    .from("assets")
    .select("id, asset_tag, old_tag, name, serial_number, status, category_id, location_id, assigned_employee_id, assigned_department_id, category:asset_categories!inner(name, section), holder:employees(full_name), held_department:departments!assets_assigned_department_fk(name)")
    .eq("organization_id", organizationId)
    .order("asset_tag");
  if (section) query = query.eq("category.section", section);
  if (excludeStatuses.length) query = query.not("status", "in", `(${excludeStatuses.join(",")})`);

  const { data } = await query;
  return (data ?? []).map((a) => ({
    id: a.id,
    tag: a.asset_tag,
    name: a.name,
    oldTag: a.old_tag,
    serial: a.serial_number,
    holder: holderLabel(a.holder, a.held_department),
    categoryId: a.category_id,
    categoryName: a.category.name,
    status: a.status,
    locationId: a.location_id,
    employeeId: a.assigned_employee_id,
    departmentId: a.assigned_department_id,
  }));
}

/** One line of text for an asset: "AST-00012 · MC/FA/... · Generator Denyo 25 kVA". */
export function pickerLabel(a: Pick<PickerAsset, "tag" | "oldTag" | "name">) {
  return [a.tag, a.oldTag, a.name].filter(Boolean).join(" · ");
}
