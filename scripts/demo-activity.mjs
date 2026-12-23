/**
 * Demo data, part 5 (2026-12-23): about 20 more of everything, so every page,
 * chart and the audit log have something to show.
 *
 *   npm run db:demo:activity
 *
 *   A. 20 employees (EMP-041 ... EMP-060)
 *   B. 20 new assets (laptops, desktops, monitors, a projector, chairs, air
 *      conditioners); 14 of them handed to the new employees
 *   C. 20 maintenance jobs, with before / during / after photos
 *   D. 20 asset requests   (approved, rejected, waiting, cancelled)
 *   E. 20 asset returns    (received, rejected, waiting, cancelled)
 *   F. 20 replacement / upgrade requests (all five statuses)
 *   G. 20 disposal requests (completed, approved, waiting, rejected)
 *
 * HOW: unlike parts 1-4 (which insert rows with the secret key), this script
 * connects to the database (SUPABASE_DB_URL) and does every step AS the demo
 * login who would do it in real life (ICT Officer, Staff ...), through the same
 * database functions the app uses (request_asset, review_asset_request,
 * relocate_asset ...). So all the business rules are checked, notifications are
 * sent, and the audit log shows who did what. Only a disposal APPROVAL needs an
 * Administrator; there is no demo Administrator login on purpose (its password
 * would be public), so that one step is done by the database owner and the
 * audit log shows it as "System".
 *
 * Every person, serial number and price is MADE UP. Photos: the asset's own
 * photo (or one of the same model) with a "BEFORE / DURING / AFTER" band and
 * the words "Demo photo"; a drawn picture when there is no photo.
 * Skips everything when employee EMP-041 already exists (safe to run twice).
 */
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import sharp from "sharp";

const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
const storage = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
}).storage.from("asset-files");
await db.connect();

const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];

// ---------------------------------------------------------------------------
// Who does what: run a piece of work as a demo login (inside one transaction,
// with the same "logged-in user" settings Supabase gives a real request).
// ---------------------------------------------------------------------------
const users = Object.fromEntries((await q(
  "select p.email, p.id from public.profiles p where p.email like '%@example.com'")).map((u) => [u.email, u.id]));
const ICT = "ict.officer@example.com";
const REQUESTERS = ["staff@example.com", "staff2@example.com", "management@example.com", "auditor@example.com"];

// DRY_RUN=1: do everything inside ONE transaction that is rolled back at the
// end, and skip the photo uploads. Use it to check the script without changing data.
const DRY = process.env.DRY_RUN === "1";
if (DRY) await db.query("begin");

async function as(email, work) {
  await db.query(DRY ? "savepoint step" : "begin");
  try {
    if (email) {
      await db.query("select set_config('request.jwt.claims', $1, true), set_config('role', 'authenticated', true)",
        [JSON.stringify({ sub: users[email], role: "authenticated" })]);
    }
    const result = await work();
    if (DRY) {
      // Back to the database owner for the next step (the settings above last until the transaction ends).
      await db.query("select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true)");
      await db.query("release savepoint step");
    } else {
      await db.query("commit");
    }
    return result;
  } catch (error) {
    await db.query(DRY ? "rollback to savepoint step" : "rollback");
    throw new Error(`${email ?? "owner"}: ${error.message}`);
  }
}

const org = await one("select id, name from public.organizations");
if (await one("select 1 from public.employees where organization_id = $1 and staff_no = 'EMP-041'", [org.id])) {
  console.log("Demo activity (part 5) is already loaded.");
  await db.end();
  process.exit(0);
}
for (const email of [ICT, ...REQUESTERS]) {
  if (!users[email]) throw new Error(`Demo login ${email} is missing: run npm run db:demo first.`);
}
console.log(`Loading demo activity into ${org.name}...`);

/** Name -> id lookups. */
const lookup = async (table, where = "") => Object.fromEntries((await q(
  `select id, name from public.${table} where organization_id = $1 ${where}`, [org.id])).map((r) => [r.name, r.id]));
const dept = await lookup("departments");
const room = await lookup("locations");
const cat = await lookup("asset_categories");
const brand = await lookup("brands");
const model = Object.fromEntries((await q(
  "select m.id, b.name || '/' || m.name as name from public.models m join public.brands b on b.id = m.brand_id where m.organization_id = $1",
  [org.id])).map((r) => [r.name, r.id]));

/** Same serial numbers on every run. */
let seed = 2026;
const serial = (prefix) => prefix + Array.from({ length: 8 }, () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789"[Math.floor((seed / 2147483648) * 34)];
}).join("");
/** "2026-12-23" minus n days. */
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// A. 20 employees
// ---------------------------------------------------------------------------
const PEOPLE = [
  ["Ahmad Fikri bin Zulkifli", "Finance", "Accounts Executive"],
  ["Nur Aisyah binti Hamdan", "Human Resources", "HR Executive"],
  ["Lee Jia Hui", "Engineering", "Mechanical Engineer"],
  ["Kavitha a/p Ramasamy", "Finance", "Finance Manager"],
  ["Mohd Hafiz bin Ismail", "Operations", "Operations Supervisor"],
  ["Wong Kar Mun", "Information Technology", "Network Engineer"],
  ["Siti Khadijah binti Omar", "Administration", "Admin Assistant"],
  ["Rajesh a/l Subramaniam", "Engineering", "Electrical Engineer"],
  ["Farah Nadia binti Yusof", "Corporate Communications", "Communications Executive"],
  ["Chua Wei Ming", "Operations", "Logistics Coordinator"],
  ["Amirul Hakim bin Rosli", "Information Technology", "IT Support Technician"],
  ["Priya a/p Ganesan", "Human Resources", "Recruitment Executive"],
  ["Ng Siew Ling", "Finance", "Account Assistant"],
  ["Hairul Azmi bin Kassim", "Operations", "Driver"],
  ["Tan Boon Keat", "Engineering", "Project Engineer"],
  ["Nurul Izzati binti Halim", "Administration", "Receptionist"],
  ["Muthu a/l Krishnan", "Operations", "Technician"],
  ["Lim Pei Shan", "Corporate Communications", "Graphic Designer"],
  ["Syafiq Danial bin Mazlan", "Information Technology", "Junior Developer"],
  ["Goh Mei Yee", "Finance", "Procurement Executive"],
];
const newEmployees = await as(ICT, async () => {
  const ids = [];
  for (const [i, [name, department, job]] of PEOPLE.entries()) {
    const words = name.toLowerCase().replace(/ (bin|binti|a\/l|a\/p) /, " ").split(" ");
    const row = await one(
      `insert into public.employees (organization_id, full_name, staff_no, email, phone, job_title, department_id, location_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [org.id, name, `EMP-${String(41 + i).padStart(3, "0")}`, `${words[0]}.${words.at(-1)}@example.com`,
        `01${(i % 9) + 1}-${310 + i * 23} ${String(4000 + i * 271).slice(0, 4)}`, job, dept[department],
        room[job === "Receptionist" ? "Reception" : "Open office"]]);
    ids.push(row.id);
  }
  return ids;
});
console.log(`A. ${newEmployees.length} employees`);

// ---------------------------------------------------------------------------
// B. 20 new assets; 14 handed to the new employees by the ICT Officer
// ---------------------------------------------------------------------------
const laptopFields = (cpu, ram) => ({ cpu, ram_gb: ram, storage: "512 GB NVMe SSD", os_version: "Windows 11 Pro",
  antivirus: "Microsoft Defender for Business", last_patch_date: "2026-12-10" });
// [name, category, brand/model, cost, bought, warranty years, custom fields, room]
const NEW_ASSETS = [
  ...[0, 1].map((n) => ["Dell Latitude 5440", "Laptop", "Dell/Latitude 5440", 4890, `2026-0${3 + n}-12`, 3, laptopFields("Intel Core i5-1345U", 16)]),
  ...[0, 1].map((n) => ["Lenovo ThinkPad T14 Gen 4", "Laptop", "Lenovo/ThinkPad T14 Gen 4", 5650, `2026-0${5 + n}-04`, 3, laptopFields("Intel Core i7-1355U", 16)]),
  ...[0, 1].map((n) => ["HP EliteBook 840 G10", "Laptop", "HP/EliteBook 840 G10", 6180, `2026-0${7 + n}-21`, 3, laptopFields("Intel Core i7-1365U", 32)]),
  ...[0, 1, 2].map((n) => ["Dell OptiPlex 7010", "Desktop", "Dell/OptiPlex 7010", 3590, `2026-0${2 + n}-18`, 3, laptopFields("Intel Core i5-13500", 16)]),
  ...[0, 1, 2, 3, 4].map((n) => ['Dell 24" monitor P2423D', "Monitor", "Dell/P2423D", 899, `2026-${String(6 + n).padStart(2, "0")}-09`, 3,
    { screen_size_inch: 24, resolution: "2560 x 1440", connections: "HDMI, DisplayPort, USB" }]),
  ["Epson EB-X51 projector", "Printer & projector", "Epson/EB-X51", 2290, "2026-04-28", 2, {}, "Meeting Room"],
  ...[0, 1, 2].map(() => ["Ergonomic mesh office chair", "Office chair", null, 650, "2026-09-15", 1, {}, "Open office"]),
  ...[0, 1].map((n) => ["Daikin wall split 1.5 HP", "Air conditioner", "Daikin/FTKF35C (1.5 HP)", 2150, `2026-1${n}-03`, 2,
    { horsepower: 1.5, refrigerant: "R32" }, n ? "Reception" : "Meeting Room"]),
];
const newAssets = await as(ICT, async () => {
  const rows = [];
  for (const [name, category, bm, cost, bought, years, fields, where] of NEW_ASSETS) {
    const warranty = `${Number(bought.slice(0, 4)) + years}${bought.slice(4)}`;
    rows.push(await one(
      `insert into public.assets (organization_id, name, category_id, brand_id, model_id, location_id, department_id, status,
         purchase_date, purchase_cost, supplier, warranty_expiry, serial_number, custom_fields)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) returning id, asset_tag, name`,
      [org.id, name, cat[category], bm ? brand[bm.split("/")[0]] : null, bm ? model[bm] : null,
        room[where ?? "IT Store"], where ? dept.Administration : dept["Information Technology"], "available",
        bought, cost, bm?.startsWith("Daikin") ? "CoolAir Services Sdn Bhd" : category === "Office chair" ? "Office Hub Furniture Sdn Bhd" : "Compu Solutions Sdn Bhd",
        warranty, serial(bm ? bm.slice(0, 2).toUpperCase() : "CH"), fields]));
  }
  // The 14 computers and monitors go to the first 14 new employees.
  for (const [i, asset] of rows.slice(0, 14).entries()) {
    await q("select public.relocate_asset($1, $2, $3, $4, $5)",
      [asset.id, newEmployees[i], room["Open office"], NEW_ASSETS[i][4], "New starter: first computer set"]);
  }
  return rows;
});
console.log(`B. ${newAssets.length} assets (14 handed over)`);

// ---------------------------------------------------------------------------
// C. 20 maintenance jobs with photos
// ---------------------------------------------------------------------------
// [category, type, final status, title, vendor, cost, done days ago (or planned in days), details]
const JOBS = [
  ["Laptop", "repair", "completed", "Battery replacement", "Compu Solutions Sdn Bhd", 320, 300, "Battery health 54%, laptop shut down at 20%."],
  ["Laptop", "repair", "completed", "Keyboard replacement", "Tech Dynamic Sdn Bhd", 280, 255, "Coffee spill; several keys dead."],
  ["Laptop", "repair", "completed", "Screen flickering: LCD cable", "Tech Dynamic Sdn Bhd", 190, 210, "Screen flickers when the lid moves."],
  ["Laptop", "repair", "completed", "Fan cleaning and thermal paste", "Compu Solutions Sdn Bhd", 120, 160, "Very loud fan, overheating in meetings."],
  ["Laptop", "repair", "in_progress", "Charging port repair", "Tech Dynamic Sdn Bhd", null, 6, "Charges only at a certain angle."],
  ["Laptop", "repair", "cancelled", "Touchpad not responding", "Compu Solutions Sdn Bhd", null, 40, "Fixed by a driver update; no repair needed."],
  ["Desktop", "repair", "completed", "Power supply replacement", "Compu Solutions Sdn Bhd", 260, 120, "PC switches off by itself."],
  ["Desktop", "repair", "in_progress", "Windows reinstall after disk errors", "In-house (ICT)", 0, 3, "SMART warnings on the SSD; data backed up."],
  ["Printer & projector", "repair", "completed", "Paper pickup roller replacement", "Canon Marketing Malaysia", 180, 95, "Paper jams on tray 2."],
  ["Printer & projector", "scheduled", "completed", "Annual service", "Canon Marketing Malaysia", 450, 60, "Cleaning, firmware update, test prints."],
  ["Air conditioner", "scheduled", "completed", "Quarterly servicing", "CoolAir Services Sdn Bhd", 150, 280, "Chemical wash and filter cleaning."],
  ["Air conditioner", "repair", "completed", "Gas top-up and leak repair", "CoolAir Services Sdn Bhd", 380, 180, "Not cold; small leak at the flare joint."],
  ["Air conditioner", "repair", "completed", "Water leaking: drain pipe", "CoolAir Services Sdn Bhd", 120, 35, "Water dripping on the desk below."],
  ["Air conditioner", "scheduled", "scheduled", "Quarterly servicing", "CoolAir Services Sdn Bhd", null, -14, null],
  ["Company car", "scheduled", "completed", "10,000 km service", "Proton Service Centre Glenmarie", 420, 230, "Oil, filters, brake check."],
  ["Company car", "repair", "completed", "Four new tyres", "Tyre Plus Shah Alam", 1120, 75, "Tread below the safe limit."],
  ["Company car", "scheduled", "scheduled", "20,000 km service", "Perodua Service Centre Shah Alam", null, -21, null],
  ["Generator", "scheduled", "scheduled", "Annual service and load test", "Power Gen Machinery Sdn Bhd", null, -30, null],
  ["Company Motorcycle", "scheduled", "completed", "Service and oil change", "Yamaha Authorised Service Centre", 85, 50, "Every 3,000 km."],
  ["Network switch", "repair", "in_progress", "Fan failure: warranty replacement (RMA)", "Ubiquiti distributor", 0, 2, "Fan alarm in the controller."],
];

/** A demo photo: the asset's (model's) photo with a coloured band, or a drawn card. */
async function demoPhoto(basePath, stage, label) {
  const colors = { before: "#dc2626", during: "#d97706", after: "#16a34a" };
  const words = { before: "BEFORE · fault reported", during: "DURING · repair in progress", after: "AFTER · repaired and tested" };
  const band = Buffer.from(`<svg width="1200" height="110" xmlns="http://www.w3.org/2000/svg">
    <rect width="1200" height="110" fill="${colors[stage]}" opacity="0.92"/>
    <text x="36" y="50" font-family="Arial" font-size="38" font-weight="bold" fill="white">${words[stage]}</text>
    <text x="36" y="90" font-family="Arial" font-size="26" fill="white">${label.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>
    <text x="1164" y="90" font-family="Arial" font-size="22" fill="white" text-anchor="end" opacity="0.85">Demo photo</text></svg>`);
  let base;
  if (basePath) {
    const { data } = await storage.download(basePath);
    if (data) {
      // First the same size for every photo (sharp does one resize per pipeline, hence two steps).
      const sized = await sharp(Buffer.from(await data.arrayBuffer())).rotate().resize(1200, 900, { fit: "cover" }).toBuffer();
      // A little different per stage, so the three photos are not identical.
      if (stage === "before") base = await sharp(sized).modulate({ saturation: 0.55, brightness: 0.92 }).toBuffer();
      else if (stage === "during") base = await sharp(sized).extract({ left: 150, top: 110, width: 900, height: 680 }).resize(1200, 900).toBuffer();
      else base = sized;
    }
  }
  if (!base) {
    base = await sharp(Buffer.from(`<svg width="1200" height="900" xmlns="http://www.w3.org/2000/svg">
      <rect width="1200" height="900" fill="#1e293b"/><rect x="250" y="220" width="700" height="420" rx="28" fill="#334155" stroke="#64748b" stroke-width="8"/>
      <circle cx="600" cy="430" r="90" fill="none" stroke="${colors[stage]}" stroke-width="14"/></svg>`)).png().toBuffer();
  }
  return sharp(base).composite([{ input: band, gravity: "south" }]).jpeg({ quality: 80 }).toBuffer();
}

// Pick assets for the jobs: in service, not held by a demo login, no open job, preferably with a photo.
const candidates = await q(
  `select a.id, a.asset_tag, a.name, c.name as category,
     coalesce(a.photo_path, (select b.photo_path from public.assets b
       where b.model_id = a.model_id and b.photo_path is not null limit 1)) as photo
   from public.assets a join public.asset_categories c on c.id = a.category_id
   where a.organization_id = $1 and a.status in ('in_use', 'available') and not a.requestable
     and not exists (select 1 from public.maintenance_records m where m.asset_id = a.id and m.status in ('scheduled', 'in_progress'))
     and (a.assigned_employee_id is null or a.assigned_employee_id not in
          (select e.id from public.employees e where e.user_id is not null))
   order by (a.photo_path is null), a.purchase_date nulls last`, [org.id]);
const used = new Set();
let photoCount = 0;
let jobCount = 0;
for (const [category, type, status, title, vendor, cost, days, details] of JOBS) {
  const asset = candidates.find((a) => a.category === category && !used.has(a.id));
  if (!asset) { console.log(`   (no ${category} free for "${title}")`); continue; }
  used.add(asset.id);
  const done = days > 0 ? daysAgo(days) : null;
  const started = days > 0 ? daysAgo(days + 2) : null;
  const planned = days < 0 ? daysAgo(days) : type === "scheduled" ? started : null;
  await as(ICT, async () => {
    // 1. Log the job (scheduled first, like in the app), with a "before" photo for repairs.
    const job = await one(
      `insert into public.maintenance_records (organization_id, asset_id, type, status, title, description, vendor, scheduled_date)
       values ($1, $2, $3, 'scheduled', $4, $5, $6, $7) returning id`,
      [org.id, asset.id, type, title, details, vendor, planned]);
    const addPhoto = async (stage) => {
      const path = `${org.id}/${asset.id}/maintenance/${job.id}/${stage}-${Date.now()}-${photoCount}.jpg`;
      const photo = await demoPhoto(asset.photo, stage, `${asset.asset_tag} · ${title}`);
      if (!DRY) {
        const { error } = await storage.upload(path, photo, { contentType: "image/jpeg" });
        if (error) throw new Error(`photo upload: ${error.message}`);
      }
      await q("insert into public.maintenance_photos (organization_id, maintenance_id, stage, path) values ($1, $2, $3, $4)",
        [org.id, job.id, stage, path]);
      photoCount++;
    };
    if (status === "scheduled") return;
    if (status === "cancelled") {
      await q("update public.maintenance_records set status = 'cancelled' where id = $1", [job.id]);
      return;
    }
    await addPhoto("before");
    // 2. Work starts: the asset becomes "Under maintenance" (database trigger).
    await q("update public.maintenance_records set status = 'in_progress', started_on = $2 where id = $1", [job.id, started]);
    if (status === "in_progress") { await addPhoto("during"); return; }
    if (cost > 300) await addPhoto("during");
    await addPhoto("after");
    // 3. Finished: cost and date; the asset goes back to In use / Available.
    await q(
      `update public.maintenance_records set status = 'completed', completed_on = $2, cost = $3,
         next_due_date = case when type = 'scheduled' then ($2::date + interval '3 months')::date end
       where id = $1`, [job.id, done, cost]);
  });
  jobCount++;
}
console.log(`C. ${jobCount} maintenance jobs, ${photoCount} photos`);

// ---------------------------------------------------------------------------
// D. 20 asset requests (from the request pool in the IT Store)
// ---------------------------------------------------------------------------
const pool = await q(
  `select id, asset_tag, name from public.assets
   where organization_id = $1 and requestable and status = 'available' and assigned_employee_id is null
   order by asset_tag`, [org.id]);
const WHY = [
  "My current laptop is too slow for the new finance system.", "I travel to sites every week and need a laptop.",
  "Second screen for design work.", "New intern starting next month in our team.", "Need a spare machine for training sessions.",
  "My laptop is in repair; I need one to keep working.", "Working on the ERP project, need more memory.",
];
const requestIds = { approved: [], pending: [], rejected: [], cancelled: [] };
// [status, which pool asset] - rejected / cancelled first, so the same assets can be asked for again.
const PLAN = [
  ...[0, 1, 2, 3].map((i) => ["rejected", i]), ...[4, 5, 6].map((i) => ["cancelled", i]),
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ["approved", i + 4]), ...[0, 1, 2, 3, 12].map((i) => ["pending", i]),
];
for (const [n, [status, index]] of PLAN.entries()) {
  const asset = pool[index];
  const requester = REQUESTERS[n % REQUESTERS.length];
  if (!asset) continue;
  const id = await as(requester, async () =>
    (await one("select public.request_asset($1, $2) as id", [asset.id, WHY[n % WHY.length]])).id);
  if (status === "cancelled") await as(requester, () => q("select public.cancel_asset_request($1)", [id]));
  if (status === "approved") await as(ICT, () => q("select public.review_asset_request($1, true, $2)", [id, "Approved. Collect it from the IT Store."]));
  if (status === "rejected") await as(ICT, () => q("select public.review_asset_request($1, false, $2)",
    [id, "Not this one: it is kept for new starters. Please ask for another unit."]));
  requestIds[status].push(id);
}
console.log(`D. ${Object.values(requestIds).flat().length} asset requests`);

// ---------------------------------------------------------------------------
// E. 20 asset returns: each demo login returns five things
// ---------------------------------------------------------------------------
const RETURNS = [
  ["received", "upgrade", "Got the new laptop; returning the old one."],
  ["received", "repair", "Hinge cracked, screen wobbles."],
  ["rejected", "not_needed", "Not using the second monitor any more."],
  ["pending", "not_needed", "Project finished, the spare unit is not needed."],
  ["cancelled", "other", "Moving desks (cancelled: I can keep it)."],
];
let returnCount = 0;
for (const email of REQUESTERS) {
  const held = await q(
    `select a.id from public.assets a join public.employees e on e.id = a.assigned_employee_id
     where e.user_id = $1 and a.status in ('in_use', 'damaged') order by a.asset_tag`, [users[email]]);
  for (const [i, [status, reason, details]] of RETURNS.entries()) {
    const asset = held[i];
    if (!asset) continue;
    const id = await as(email, async () =>
      (await one("select public.request_asset_return($1, $2, $3) as id", [asset.id, reason, details])).id);
    if (status === "received") await as(ICT, () => q("select public.review_asset_return($1, true, $2, $3)",
      [id, room["IT Store"], reason === "repair" ? "Received; sent for hinge repair." : "Received in good condition."]));
    if (status === "rejected") await as(ICT, () => q("select public.review_asset_return($1, false, null, $2)",
      [id, "Please keep it: your team still needs a second screen."]));
    if (status === "cancelled") await as(email, () => q("select public.cancel_asset_return($1)", [id]));
    returnCount++;
  }
}
console.log(`E. ${returnCount} asset returns`);

// ---------------------------------------------------------------------------
// F. 20 replacement / upgrade requests for computers that someone holds
// ---------------------------------------------------------------------------
const heldComputers = await q(
  `select a.id, a.name, e.user_id from public.assets a join public.asset_categories c on c.id = a.category_id
   join public.employees e on e.id = a.assigned_employee_id
   where a.organization_id = $1 and c.name in ('Laptop', 'Desktop') and a.status = 'in_use'
     and not exists (select 1 from public.maintenance_records m where m.asset_id = a.id and m.status = 'in_progress')
   order by (e.user_id is null), a.asset_tag`, [org.id]);
const ITEMS = [
  ["replacement", ["damaged"], [{ description: "Laptop charger 65W USB-C", qty: 1, old_returned: true }], "Charger stopped working, the light does not turn on."],
  ["replacement", ["worn_out"], [{ description: "Laptop battery", qty: 1, old_returned: true }], "Battery lasts only 40 minutes."],
  ["replacement", ["damaged"], [{ description: "Wireless mouse", qty: 1, old_returned: true }, { description: "Keyboard", qty: 1, old_returned: true }], "Mouse double-clicks, two keys stuck."],
  ["replacement", ["lost"], [{ description: "Laptop bag", qty: 1, old_returned: false }], "Bag left in a Grab car, could not be found."],
  ["replacement", ["damaged"], [{ description: "HDMI to USB-C adapter", qty: 1, old_returned: true }], "Adapter loose, the screen goes black."],
  ["upgrade", ["ram"], [{ component: "RAM", current: "8 GB DDR4", requested: "16 GB DDR4", qty: 1 }], "Excel and Teams together make the laptop freeze."],
  ["upgrade", ["storage"], [{ component: "SSD", current: "256 GB", requested: "512 GB NVMe", qty: 1 }], "Disk always full with project drawings."],
  ["upgrade", ["software"], [{ component: "Operating system", current: "Windows 10 Pro", requested: "Windows 11 Pro", qty: 1 }], "Windows 10 support has ended."],
  ["upgrade", ["ram", "storage"], [{ component: "RAM", current: "16 GB", requested: "32 GB", qty: 1 }, { component: "SSD", current: "512 GB", requested: "1 TB", qty: 1 }], "AutoCAD models are too big for this machine."],
  ["upgrade", ["software"], [{ component: "Microsoft 365", current: "Business Basic", requested: "Business Standard", qty: 1 }], "Needs desktop Office apps for reports."],
];
const ITEM_STATUSES = ["completed", "completed", "completed", "approved", "approved", "pending", "pending", "pending", "rejected", "cancelled"];
let itemCount = 0;
for (let n = 0; n < 20 && n < heldComputers.length * 2; n++) {
  const [kind, reasons, items, problem] = ITEMS[(n < 10 ? n % 5 : 5 + (n % 5))];
  const asset = heldComputers[n % heldComputers.length];
  const status = ITEM_STATUSES[n % ITEM_STATUSES.length];
  // The holder sends it if they have a login; otherwise the ICT Officer fills it in for them.
  const sender = Object.keys(users).find((e) => users[e] === asset.user_id) ?? ICT;
  let id;
  try {
    id = await as(sender, async () => (await one("select public.submit_item_request($1, $2, $3, null, $4, $5) as id",
      [kind, asset.id, reasons, JSON.stringify(items), problem])).id);
  } catch (error) {
    if (/already has an open/.test(error.message)) continue; // one open request per asset and kind
    throw error;
  }
  if (["approved", "completed"].includes(status)) await as(ICT, () => q("select public.review_item_request($1, true, $2)", [id, "OK, approved."]));
  if (status === "rejected") await as(ICT, () => q("select public.review_item_request($1, false, $2)", [id, "Still under warranty: we will claim it from the supplier instead."]));
  if (status === "cancelled") await as(sender, () => q("select public.cancel_item_request($1)", [id]));
  if (status === "completed") {
    await as(ICT, () => q("select public.complete_item_request($1, $2, $3, $4, $5, $6, $7)",
      [id, n % 2 ? "stock" : "purchase", kind === "replacement" ? serial("RP") : null, daysAgo(n + 1),
        kind === "replacement" ? "disposed" : "it_store", kind === "upgrade" ? true : null, "Done and tested with the user."]));
  }
  itemCount++;
}
console.log(`F. ${itemCount} replacement / upgrade requests`);

// ---------------------------------------------------------------------------
// G. 20 disposals of the oldest unused assets
// ---------------------------------------------------------------------------
const admin = (await one(
  "select user_id from public.organization_members where organization_id = $1 and role = 'admin' and status = 'active' order by created_at limit 1",
  [org.id])).user_id;
const old = await q(
  `select a.id, a.name, a.purchase_cost from public.assets a
   where a.organization_id = $1 and a.status = 'available' and a.assigned_employee_id is null and not a.requestable
     and a.asset_tag not in ('AST-00016', 'AST-00019', 'AST-00020') and not (a.id = any ($2::uuid[]))
     and not exists (select 1 from public.disposal_requests d where d.asset_id = a.id and d.status in ('pending', 'approved'))
     and not exists (select 1 from public.maintenance_records m where m.asset_id = a.id and m.status in ('scheduled', 'in_progress'))
   order by a.purchase_date nulls first limit 20`, [org.id, [...used]]);
const METHODS = [["written_off", "Beyond economical repair; parts are no longer sold."], ["recycled", "Old and slow, replaced by a new unit. E-waste recycler."],
  ["sold", "Still works; sell to staff by sealed bid."], ["donated", "Working but not needed; donate to the nearby school."], ["scrapped", "Rusty and broken, scrap dealer to collect."]];
const DISPOSAL_STATUSES = ["completed", "completed", "approved", "pending", "completed", "rejected", "completed", "approved", "pending", "completed",
  "completed", "pending", "approved", "rejected", "completed", "pending", "approved", "completed", "rejected", "pending"];
let disposalCount = 0;
for (const [n, asset] of old.entries()) {
  const [method, reason] = METHODS[n % METHODS.length];
  const status = DISPOSAL_STATUSES[n];
  const value = method === "sold" ? Math.round(Number(asset.purchase_cost ?? 0) * 0.1) : 0;
  const id = await as(ICT, async () => (await one("select public.request_disposal($1, $2, $3, $4) as id",
    [asset.id, method, reason, value])).id);
  if (status !== "pending") {
    // The approval needs an Administrator (there is no demo Administrator login): done by the database owner.
    await as(null, () => q(
      `update public.disposal_requests set status = $2, reviewed_by = $3, reviewed_at = now(), review_notes = $4 where id = $1`,
      [id, status === "rejected" ? "rejected" : "approved", admin,
        status === "rejected" ? "Keep it as a spare for now." : "Approved. Follow the e-waste rules."]));
  }
  if (status === "completed") await as(ICT, () => q("select public.complete_disposal($1, $2, $3, $4)",
    [id, daysAgo(2 + n), value, method === "sold" ? "Sold to the highest bidder." : "Collected by the vendor; receipt filed."]));
  disposalCount++;
}
console.log(`G. ${disposalCount} disposal requests`);

if (DRY) await db.query("rollback");
await db.end();
console.log(DRY ? "Dry run: everything was rolled back." : "Done.");
