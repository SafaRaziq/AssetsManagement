/**
 * Loads DEMO data into the company (the one organization in the database).
 *
 * Usage (from the project folder):   npm run db:demo
 *
 * The data follows the layout of a real company asset spreadsheet (old tag like
 * MC/FA/CP/2025/001-1, CPU/RAM/storage, OS, antivirus, last patch date, UniFlow),
 * but every person, serial number and price here is MADE UP.
 *
 * Part 1 (this file): departments, HQ Shah Alam and its rooms, categories,
 * brands, 12 employees, 5 demo logins, 15 assets and 7 maintenance jobs.
 * Part 2 (scripts/demo-company.mjs): grows the company to 30 employees with
 * servers, network and Wi-Fi, desks, chairs, cabinets, sofas, air conditioners,
 * and three disposal requests (one disposed, one waiting, one approved).
 * Part 3 (scripts/demo-request-pool.mjs): 20 spare laptops and desktops in the
 * IT Store, open for asset requests.
 * Part 4 (scripts/demo-command-center.mjs): better details for some assets (car
 * prices, plates, road tax), Monitor and TV categories, the Command Center room
 * with its video wall, TVs and operator screens, and a monitor per desktop user.
 * Part 5 (scripts/demo-activity.mjs, run on its own: npm run db:demo:activity): 20 more of
 * everything (employees, assets, maintenance + photos, requests, returns, disposals), done as the demo logins.
 *
 * It uses the server-only secret key (from .env.local), so it bypasses RLS:
 * never run code like this in the browser. Every step skips what is already
 * there (part 1: employee EMP-011; part 2: EMP-040; maintenance and disposals:
 * any row; part 3: old tag MC/FA/CP/2026/501; part 4: the Command Center room), so running it twice is safe.
 *
 * Demo logins (password Password123!):
 *   ict.officer@example.com  ICT Officer        management@example.com  Management / Viewer
 *   staff@example.com        Staff              auditor@example.com      Auditor
 *   staff2@example.com       Staff
 */
import { createClient } from "@supabase/supabase-js";
import { growCompany, loadDisposals } from "./demo-company.mjs";
import { loadRequestPool } from "./demo-request-pool.mjs";
import { fixDemoDetails, loadCommandCenter } from "./demo-command-center.mjs";

const PASSWORD = "Password123!";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

/** Stop with a clear message when a step fails. */
function must(result, step) {
  if (result.error) {
    console.error(`Failed at "${step}": ${result.error.message}`);
    process.exit(1);
  }
  return result.data;
}

/** Turn a list of rows into a lookup table: name -> id. */
const byName = (rows, key = "name") => Object.fromEntries(rows.map((r) => [r[key], r.id]));

const org = must(await db.from("organizations").select("id, name").single(), "find the company");
const orgId = org.id;
const already = must(await db.from("employees").select("id").eq("organization_id", orgId).eq("staff_no", "EMP-011"), "check");
if (already.length) {
  console.log(`Demo assets and employees are already loaded in ${org.name}.`);
  await loadTheRest();
  process.exit(0);
}
console.log(`Loading demo data into ${org.name}...`);

// ---------------------------------------------------------------------------
// 1. Departments and locations
// ---------------------------------------------------------------------------
const dep = byName(must(await db.from("departments").insert([
  { organization_id: orgId, name: "Information Technology", code: "IT" },
  { organization_id: orgId, name: "Finance", code: "FIN" },
  { organization_id: orgId, name: "Human Resources", code: "HR" },
  { organization_id: orgId, name: "Engineering", code: "ENG" },
  { organization_id: orgId, name: "Administration", code: "ADM" },
  { organization_id: orgId, name: "Operations", code: "OPS" },
]).select("id, name"), "departments"));

// The company works from ONE site, HQ Shah Alam; the floors/rooms are inside it
// (they need the parent's id, so the site is inserted first).
const site = byName(must(await db.from("locations").insert([
  { organization_id: orgId, name: "HQ Shah Alam", address: "No. 8, Jalan Kilang 15/2, Seksyen 15, 40200 Shah Alam, Selangor" },
]).select("id, name"), "site"));
const room = byName(must(await db.from("locations").insert(
  ["Open office", "IT Store", "Server Room", "Reception", "Meeting Room"].map((name) => (
    { organization_id: orgId, parent_id: site["HQ Shah Alam"], name })),
).select("id, name"), "rooms"));
const loc = { ...site, ...room };

// ---------------------------------------------------------------------------
// 2. Categories (one or more per menu section) and their extra fields
// ---------------------------------------------------------------------------
const existingLaptop = must(await db.from("asset_categories").select("id")
  .eq("organization_id", orgId).ilike("name", "laptop"), "find Laptop category");
const newCats = [
  { name: "Desktop", code: "DSK", section: "it", useful_life_months: 60, description: "Desktop computers" },
  { name: "Company car", code: "CAR", section: "vehicle", useful_life_months: 96, description: "Cars and pickups" },
  { name: "Generator", code: "GEN", section: "machinery", useful_life_months: 120, description: "Diesel generators" },
  { name: "Office furniture", code: "FUR", section: "furniture", useful_life_months: 120, description: "Chairs, desks, cabinets" },
  { name: "Printer & projector", code: "OEQ", section: "office_equipment", useful_life_months: 60, description: "Printers, copiers, projectors" },
];
if (!existingLaptop.length) {
  newCats.unshift({ name: "Laptop", code: "LAP", section: "it", useful_life_months: 48, description: "Notebook computers" });
}
const cat = byName(must(await db.from("asset_categories")
  .insert(newCats.map((c) => ({ organization_id: orgId, ...c }))).select("id, name"), "categories"));
if (existingLaptop.length) cat.Laptop = existingLaptop[0].id;

// The same IT fields as the spreadsheet columns, for laptops and desktops.
const itFields = (categoryId) => [
  { field_key: "cpu", label: "CPU", field_type: "text", options: null },
  { field_key: "ram_gb", label: "RAM (GB)", field_type: "number", options: null },
  { field_key: "storage", label: "Storage", field_type: "text", options: null },
  { field_key: "os_version", label: "OS version", field_type: "select", options: ["Windows 11 Pro", "Windows 10 Pro"] },
  { field_key: "antivirus", label: "Antivirus / EDR", field_type: "text", options: null },
  { field_key: "last_patch_date", label: "Last patch date", field_type: "date", options: null },
  { field_key: "uniflow_setup", label: "UniFlow set up", field_type: "boolean", options: null },
].map((f, i) => ({ ...f, category_id: categoryId, sort_order: i + 1 }));
const fields = [
  ...itFields(cat.Laptop),
  ...itFields(cat.Desktop),
  { category_id: cat["Company car"], field_key: "plate_no", label: "Plate number", field_type: "text", options: null, sort_order: 1 },
  { category_id: cat["Company car"], field_key: "road_tax_expiry", label: "Road tax expiry", field_type: "date", options: null, sort_order: 2 },
  { category_id: cat["Company car"], field_key: "mileage_km", label: "Mileage (km)", field_type: "number", options: null, sort_order: 3 },
  { category_id: cat.Generator, field_key: "capacity_kva", label: "Capacity (kVA)", field_type: "number", options: null, sort_order: 1 },
  { category_id: cat["Printer & projector"], field_key: "uniflow_setup", label: "UniFlow set up", field_type: "boolean", options: null, sort_order: 1 },
];
// Same keys on every row (missing keys would be sent as NULL), and is_required false.
must(await db.from("custom_field_definitions")
  .insert(fields.map((f) => ({ organization_id: orgId, is_required: false, ...f }))), "custom fields");

// ---------------------------------------------------------------------------
// 3. Brands and models
// ---------------------------------------------------------------------------
const brandModels = {
  Dell: ["Latitude 3440", "Latitude 5440", "Latitude 3420", "OptiPlex 7010"],
  HP: ["ProBook 440 G10", "EliteBook 840 G10", "ProBook 440 G8"],
  Lenovo: ["ThinkPad E14 Gen 5", "ThinkPad T14 Gen 4"],
  Toyota: ["Hilux 2.4"],
  Proton: ["X50"],
  Denyo: ["DCA-25ESK"],
  Canon: ["imageRUNNER ADVANCE DX C3926"],
  Epson: ["EB-X51"],
};
// The sections each brand belongs to (the asset form only offers matching brands).
const brandSections = {
  Dell: ["it"], HP: ["it", "office_equipment"], Lenovo: ["it"], Toyota: ["vehicle"], Proton: ["vehicle"],
  Denyo: ["machinery"], Canon: ["office_equipment"], Epson: ["office_equipment"],
};
const brand = byName(must(await db.from("brands")
  .insert(Object.keys(brandModels).map((name) => ({ organization_id: orgId, name, sections: brandSections[name] })))
  .select("id, name"), "brands"));
const model = byName(must(await db.from("models").insert(Object.entries(brandModels).flatMap(([b, models]) =>
  models.map((name) => ({ organization_id: orgId, brand_id: brand[b], name })))).select("id, name"), "models"));

// ---------------------------------------------------------------------------
// 4. Demo logins (members) and employees (people who hold assets)
// ---------------------------------------------------------------------------
const logins = [
  { email: "ict.officer@example.com", role: "asset_manager", name: "Aiman Hakimi bin Roslan" },
  { email: "management@example.com", role: "viewer", name: "Nurul Huda binti Kamal" },
  { email: "auditor@example.com", role: "auditor", name: "Lim Wei Jie" },
  { email: "staff@example.com", role: "staff", name: "Muhammad Danial bin Azmi" },
  { email: "staff2@example.com", role: "staff", name: "Tan Mei Ling" },
];
const userIdOf = {};
for (const l of logins) {
  const { data, error } = await db.auth.admin.createUser({
    email: l.email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: l.name },
  });
  if (error) {
    console.error(`Could not create ${l.email}: ${error.message} (delete it under Users & members first?)`);
    process.exit(1);
  }
  userIdOf[l.name] = data.user.id;
  must(await db.from("organization_members").insert({ organization_id: orgId, user_id: data.user.id, role: l.role }), `member ${l.email}`);
}

const people = [
  ["EMP-011", "Aiman Hakimi bin Roslan", "IT Executive", "Information Technology", "Open office"],
  ["EMP-012", "Nurul Huda binti Kamal", "Finance Manager", "Finance", "Open office"],
  ["EMP-013", "Lim Wei Jie", "Internal Auditor", "Finance", "Open office"],
  ["EMP-014", "Muhammad Danial bin Azmi", "Site Engineer", "Engineering", "Open office"],
  ["EMP-015", "Tan Mei Ling", "Accounts Executive", "Finance", "Open office"],
  ["EMP-016", "Priya a/p Suresh", "HR Executive", "Human Resources", "Open office"],
  ["EMP-017", "Siti Hajar binti Osman", "Admin Assistant", "Administration", "Open office"],
  ["EMP-018", "Arjun a/l Ramesh", "Project Manager", "Engineering", "Open office"],
  ["EMP-019", "Farah Nadia binti Zulkifli", "Procurement Executive", "Administration", "Open office"],
  ["EMP-020", "Hafiz Iskandar bin Yusof", "Driver", "Operations", "HQ Shah Alam"],
  ["EMP-021", "Chong Kah Wai", "Technician", "Operations", "Open office"],
  ["EMP-022", "Nur Syafiqah binti Hamdan", "Operations Manager", "Operations", "Open office"],
];
const emp = byName(must(await db.from("employees").insert(people.map(([staffNo, name, job, d, l], i) => ({
  organization_id: orgId,
  staff_no: staffNo,
  full_name: name,
  job_title: job,
  department_id: dep[d],
  location_id: loc[l],
  email: `${name.split(" ")[0].toLowerCase()}.${staffNo.slice(-3)}@example.com`,
  phone: `012-${3456 + i * 111} ${7000 + i * 37}`,
  user_id: userIdOf[name] ?? null,
}))).select("id, full_name"), "employees"), "full_name");

// ---------------------------------------------------------------------------
// 5. Assets (the asset tag AST-00001... is generated by the database)
// ---------------------------------------------------------------------------
const it = (cpu, ram, storage, os, patch, uniflow) => ({
  cpu, ram_gb: ram, storage, os_version: os, antivirus: "Microsoft Defender for Endpoint", last_patch_date: patch, uniflow_setup: uniflow,
});
// [name, category, brand, model, old tag, serial, status, holder, department, location, purchase date, cost, supplier, warranty, custom fields, notes]
const assets = [
  ["Laptop Dell Latitude 3440", "Laptop", "Dell", "Latitude 3440", "MC/FA/CP/2025/001-1", "7HXK2Z3", "in_use", "Aiman Hakimi bin Roslan", "Information Technology", "Open office", "2025-02-10", 4299, "Tech Dynamic Sdn Bhd", "2028-02-09", it("Intel Core i5-1335U", 16, "512GB SSD", "Windows 11 Pro", "2026-11-20", true), null],
  ["Laptop HP ProBook 440 G10", "Laptop", "HP", "ProBook 440 G10", "MC/FA/CP/2025/001-2", "5CG3241K7Q", "in_use", "Tan Mei Ling", "Finance", "Open office", "2025-03-05", 3899, "Compu Solutions Sdn Bhd", "2028-03-04", it("Intel Core i5-1335U", 16, "512GB SSD", "Windows 11 Pro", "2026-11-20", true), null],
  ["Laptop Lenovo ThinkPad E14 Gen 5", "Laptop", "Lenovo", "ThinkPad E14 Gen 5", "MC/FA/CP/2025/001-3", "PF4R8T2M", "in_use", "Muhammad Danial bin Azmi", "Engineering", "Open office", "2025-04-14", 3650, "Tech Dynamic Sdn Bhd", "2028-04-13", it("AMD Ryzen 5 7530U", 16, "512GB SSD", "Windows 11 Pro", "2026-10-15", false), "Used on site; rugged sleeve issued."],
  ["Laptop Dell Latitude 5440", "Laptop", "Dell", "Latitude 5440", "MC/FA/CP/2025/001-4", "9JQW4Y3", "in_use", "Arjun a/l Ramesh", "Engineering", "Open office", "2025-06-02", 5199, "Tech Dynamic Sdn Bhd", "2028-06-01", it("Intel Core i7-1365U", 32, "1TB SSD", "Windows 11 Pro", "2026-11-20", true), null],
  ["Laptop HP EliteBook 840 G10", "Laptop", "HP", "EliteBook 840 G10", "MC/FA/CP/2025/001-5", "5CG3302HXL", "in_use", "Nur Syafiqah binti Hamdan", "Operations", "Open office", "2025-07-21", 6050, "Compu Solutions Sdn Bhd", "2028-07-20", it("Intel Core i7-1355U", 16, "1TB SSD", "Windows 11 Pro", "2026-11-05", true), null],
  ["Laptop Lenovo ThinkPad T14 Gen 4", "Laptop", "Lenovo", "ThinkPad T14 Gen 4", "MC/FA/CP/2025/001-6", "PF5A1Z9K", "available", null, "Information Technology", "IT Store", "2025-09-15", 5480, "Tech Dynamic Sdn Bhd", "2028-09-14", it("Intel Core i5-1345U", 16, "512GB SSD", "Windows 11 Pro", "2026-11-20", false), "Spare laptop for new joiners."],
  ["Laptop Dell Latitude 3420", "Laptop", "Dell", "Latitude 3420", "MC/FA/CP/2022/004-1", "3BTN8M2", "under_maintenance", null, "Human Resources", "IT Store", "2022-01-10", 3200, "Tech Dynamic Sdn Bhd", "2025-01-09", it("Intel Core i5-1135G7", 8, "256GB SSD", "Windows 10 Pro", "2026-08-12", false), "Keyboard replacement, sent to vendor."],
  ["Desktop Dell OptiPlex 7010", "Desktop", "Dell", "OptiPlex 7010", "MC/FA/CP/2024/002-1", "CQ7MZ53", "in_use", "Farah Nadia binti Zulkifli", "Administration", "Open office", "2024-11-11", 3100, "Tech Dynamic Sdn Bhd", "2027-11-10", it("Intel Core i5-13500", 16, "512GB SSD", "Windows 11 Pro", "2026-11-20", true), null],
  ["Laptop HP ProBook 440 G8", "Laptop", "HP", "ProBook 440 G8", "MC/FA/CP/2020/003-2", "5CD1087TRW", "disposed", null, "Finance", "IT Store", "2020-08-01", 3300, "Compu Solutions Sdn Bhd", "2023-07-31", it("Intel Core i5-1135G7", 8, "256GB SSD", "Windows 10 Pro", "2025-12-10", false), "Battery swollen; written off in June 2026."],
  ["Toyota Hilux 2.4 pickup", "Company car", "Toyota", "Hilux 2.4", "MC/FA/MV/2024/001", "MR0KB8CD100512345", "in_use", "Hafiz Iskandar bin Yusof", "Operations", "HQ Shah Alam", "2024-05-20", 128000, "UMW Toyota Motor", "2029-05-19", { plate_no: "WXY 2461", road_tax_expiry: "2027-05-19", mileage_km: 48210 }, null],
  ["Proton X50", "Company car", "Proton", "X50", "MC/FA/MV/2025/002", "PL1SA4GD5RB045678", "in_use", "Nurul Huda binti Kamal", "Finance", "HQ Shah Alam", "2025-01-08", 113300, "Proton Edar", "2030-01-07", { plate_no: "VMB 7314", road_tax_expiry: "2027-01-07", mileage_km: 21560 }, null],
  ["Generator Denyo 25 kVA", "Generator", "Denyo", "DCA-25ESK", "MC/FA/PM/2023/001", "4502117", "available", null, "Operations", "HQ Shah Alam", "2023-09-12", 42500, "Power Gen Machinery Sdn Bhd", "2025-09-11", { capacity_kva: 25 }, "Standby generator for HQ."],
  ["Ergonomic mesh chair", "Office furniture", null, null, "MC/FA/FF/2025/014", null, "in_use", "Siti Hajar binti Osman", "Administration", "Open office", "2025-02-20", 890, "Office Furniture Hub", "2027-02-19", {}, null],
  ["Canon imageRUNNER colour copier", "Printer & projector", "Canon", "imageRUNNER ADVANCE DX C3926", "MC/FA/OE/2024/003", "2PN04517", "in_use", "Farah Nadia binti Zulkifli", "Administration", "Open office", "2024-07-01", 18900, "Canon Marketing Malaysia", "2027-06-30", { uniflow_setup: true }, "Shared printer for the open office; Farah is the contact person."],
  ["Epson EB-X51 projector", "Printer & projector", "Epson", "EB-X51", "MC/FA/OE/2025/007", "X5LF2300478", "available", null, "Administration", "Open office", "2025-05-12", 2299, "Office Furniture Hub", "2027-05-11", { uniflow_setup: false }, "Kept in the meeting room."],
];

const rows = assets.map(([name, c, b, m, oldTag, serial, status, holder, d, l, bought, cost, supplier, warranty, custom, notes]) => ({
  organization_id: orgId,
  name,
  category_id: cat[c],
  brand_id: b ? brand[b] : null,
  model_id: m ? model[m] : null,
  old_tag: oldTag,
  serial_number: serial,
  // "Disposed" is only reachable through the disposal workflow (Phase 6 guard):
  // the old laptop starts as Available and loadDisposals() disposes of it.
  status: status === "disposed" ? "available" : status,
  assigned_employee_id: holder ? emp[holder] : null,
  department_id: dep[d],
  location_id: loc[l],
  purchase_date: bought,
  purchase_cost: cost,
  supplier,
  warranty_expiry: warranty,
  custom_fields: custom,
  notes,
}));
// One by one, so the asset tags follow the order of the list above.
const created = [];
for (const row of rows) {
  created.push(must(await db.from("assets").insert(row).select("id, asset_tag, assigned_employee_id, location_id, purchase_date").single(), row.name));
}

// ---------------------------------------------------------------------------
// 6. Relocation history: the first hand-over of every asset that has a holder
// ---------------------------------------------------------------------------
const addDays = (date, days) => new Date(new Date(date).getTime() + days * 86400000).toISOString().slice(0, 10);
must(await db.from("asset_movements").insert(created.filter((a) => a.assigned_employee_id).map((a) => ({
  organization_id: orgId,
  asset_id: a.id,
  moved_at: addDays(a.purchase_date, 3),
  from_employee_id: null,
  to_employee_id: a.assigned_employee_id,
  from_location_id: null,
  to_location_id: a.location_id,
  reason: "Issued to user after registration",
}))), "relocation history");

console.log(`Done: ${Object.keys(dep).length} departments, ${Object.keys(loc).length} locations, ${Object.keys(cat).length} categories, `
  + `${Object.keys(brand).length} brands, ${people.length} employees, ${logins.length} logins, ${created.length} assets `
  + `(${created[0].asset_tag} to ${created.at(-1).asset_tag}).`);
console.log(`Demo logins use the password ${PASSWORD}: ${logins.map((l) => l.email).join(", ")}`);
await loadTheRest();

/** Part 1 maintenance jobs, then part 2 (scripts/demo-company.mjs): 30 employees and disposals. */
async function loadTheRest() {
  await loadMaintenance();
  await growCompany(db, orgId, must);
  await loadDisposals(db, orgId, must);
  await loadRequestPool(db, orgId, must);
  await fixDemoDetails(db, orgId, must);
  await loadCommandCenter(db, orgId, must);
}

// ---------------------------------------------------------------------------
// 7. Maintenance records (Phase 5). The assets are found by serial number,
//    because their asset tags are generated by the database.
//    The database trigger sets "Under maintenance" for the job In progress.
// ---------------------------------------------------------------------------
async function loadMaintenance() {
  const existing = must(await db.from("maintenance_records").select("id").eq("organization_id", orgId).limit(1), "check maintenance");
  if (existing.length) {
    console.log("Demo maintenance records are already loaded.");
    return;
  }
  const assetRows = must(await db.from("assets").select("id, serial_number").eq("organization_id", orgId), "find assets");
  const bySerial = Object.fromEntries(assetRows.map((a) => [a.serial_number, a.id]));

  // [serial number, type, status, title, vendor, cost, planned, started, finished, next due, details]
  const jobs = [
    ["3BTN8M2", "repair", "in_progress", "Keyboard replacement", "Tech Dynamic Sdn Bhd", null, null, "2026-11-28", null, null, "Several keys not working. Waiting for the part from the vendor."],
    ["MR0KB8CD100512345", "scheduled", "completed", "40,000 km service", "UMW Toyota Service Centre", 780, "2026-06-15", "2026-06-15", "2026-06-15", "2026-12-15", "Engine oil, filters and brake check."],
    ["PL1SA4GD5RB045678", "scheduled", "scheduled", "20,000 km service", "Proton Service Centre Glenmarie", null, "2026-12-20", null, null, null, null],
    ["4502117", "scheduled", "completed", "Annual service and load test", "Power Gen Machinery Sdn Bhd", 1250, "2025-11-20", "2025-11-20", "2025-11-21", "2026-11-20", null],
    ["2PN04517", "repair", "completed", "Paper feed roller replacement", "Canon Marketing Malaysia", 0, null, "2026-09-02", "2026-09-03", null, "Covered by the service contract."],
    ["5CG3241K7Q", "repair", "completed", "Battery replacement", "Compu Solutions Sdn Bhd", 320, null, "2026-10-12", "2026-10-14", null, "Battery health below 60%."],
    ["7HXK2Z3", "repair", "cancelled", "Memory upgrade to 32 GB", "Tech Dynamic Sdn Bhd", null, null, null, null, null, "Not needed after the Windows 11 clean install."],
  ];
  const rows = jobs.filter(([serial]) => bySerial[serial]).map(
    ([serial, type, status, title, vendor, cost, planned, started, finished, nextDue, details]) => ({
      organization_id: orgId, asset_id: bySerial[serial], type, status, title, vendor, cost,
      scheduled_date: planned, started_on: started, completed_on: finished, next_due_date: nextDue, description: details,
    }));
  must(await db.from("maintenance_records").insert(rows), "maintenance records");
  console.log(`Added ${rows.length} maintenance records.`);
}
