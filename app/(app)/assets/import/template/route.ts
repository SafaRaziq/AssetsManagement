import { notFound } from "next/navigation";
import writeExcelFile, { type Row } from "write-excel-file/universal";
import { IMPORT_COLUMNS } from "@/lib/asset-import";
import { buildLocationTree } from "@/lib/locations";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

/**
 * The import template. URL: /assets/import/template?format=xlsx|csv
 *   Sheet "Assets": the column names (required ones bold) + two example rows to overwrite.
 *   Sheet "Lists" (Excel only): the categories, brands with their models, rooms,
 *   departments and staff numbers that may be used, taken from Master data.
 */
const EXAMPLES: Record<string, string>[] = [
  { name: "Dell Latitude 5440", category: "Laptop", brand: "Dell", model: "Latitude 5440", serial: "EXAMPLE-001",
    holder: "", location: "IT Store", department: "IT", status: "Available", purchaseDate: "2026-11-25",
    purchaseCost: "5290.00", supplier: "Tech Dynamic Sdn Bhd", warrantyExpiry: "2029-11-25", requestable: "Yes",
    notes: "Example row: replace or delete it" },
  { name: "Office chair", category: "Office chair", holder: "EMP-011", location: "Open office", status: "",
    purchaseDate: "25/11/2026", purchaseCost: "450", requestable: "No", notes: "Example row: held by a person = In use" },
];

export async function GET(request: Request) {
  const { organization, role } = await requireOrg();
  if (!can(role, "manageAssets")) notFound();
  const format = new URL(request.url).searchParams.get("format") === "csv" ? "csv" : "xlsx";

  if (format === "csv") {
    const quote = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const lines = [IMPORT_COLUMNS.map((c) => c.label), ...EXAMPLES.map((e) => IMPORT_COLUMNS.map((c) => e[c.key] ?? ""))]
      .map((row) => row.map(quote).join(","));
    return new Response("\uFEFF" + lines.join("\r\n") + "\r\n", {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="asset-import-template.csv"',
        "Cache-Control": "no-store",
      },
    });
  }

  // Excel: also a sheet with the names that may be used.
  const supabase = await createClient();
  const org = organization.id;
  const [cats, brands, models, locations, departments, employees] = await Promise.all([
    supabase.from("asset_categories").select("name").eq("organization_id", org).eq("is_active", true).order("name"),
    supabase.from("brands").select("id, name").eq("organization_id", org).eq("is_active", true).order("name"),
    supabase.from("models").select("name, brand_id").eq("organization_id", org).eq("is_active", true).order("name"),
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", org),
    supabase.from("departments").select("name, code").eq("organization_id", org).eq("is_active", true).order("name"),
    supabase.from("employees").select("staff_no, full_name").eq("organization_id", org).eq("is_active", true).order("staff_no"),
  ]);
  const brandName = new Map((brands.data ?? []).map((b) => [b.id, b.name]));
  const lists: string[][] = [
    (cats.data ?? []).map((c) => c.name),
    (brands.data ?? []).map((b) => b.name),
    (models.data ?? []).map((m) => `${brandName.get(m.brand_id) ?? "?"} · ${m.name}`),
    buildLocationTree(locations.data ?? []).filter((l) => l.is_active).map((l) => l.path),
    (departments.data ?? []).map((d) => `${d.name} (${d.code})`),
    (employees.data ?? []).map((e) => `${e.staff_no} · ${e.full_name}`),
    ["Available", "Damaged", "Lost", "In use (needs Held by)"],
  ];
  const listHeads = ["Categories", "Brands", "Brand · Model", "Locations", "Departments (name or code)", "Staff no. (Held by)", "Status"];
  const longest = Math.max(...lists.map((l) => l.length));

  const head = { fontWeight: "bold" as const, backgroundColor: "#E5E7EB" };
  const assets: Row[] = [
    IMPORT_COLUMNS.map((c) => ({ value: c.required ? `${c.label} *` : c.label, ...head })),
    ...EXAMPLES.map((e) => IMPORT_COLUMNS.map((c) => (e[c.key] ? { value: e[c.key], type: String } : null))),
  ];
  const listRows: Row[] = [
    listHeads.map((h) => ({ value: h, ...head })),
    ...Array.from({ length: longest }, (_, i) => lists.map((l) => (l[i] ? { value: l[i], type: String } : null))),
  ];

  const file = await writeExcelFile([
    { sheet: "Assets", data: assets, columns: IMPORT_COLUMNS.map(() => ({ width: 20 })), stickyRowsCount: 1 },
    { sheet: "Lists", data: listRows, columns: listHeads.map(() => ({ width: 30 })), stickyRowsCount: 1 },
  ]).toArrayBuffer();
  return new Response(file, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="asset-import-template.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
