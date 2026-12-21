/**
 * Demo data, part 4 (2026-12-23): monitors, TVs and a Command Center, plus
 * better details for some assets that had missing or unrealistic values.
 * Called by scripts/load-demo-data.mjs (npm run db:demo) after part 3.
 *
 *  A. fixDemoDetails(): fills in / corrects existing assets (safe to run again:
 *     it only sets values, it never adds rows).
 *  B. loadCommandCenter(): new categories Monitor and "TV & video wall", brands
 *     Samsung and LG, the room "Command Center" at HQ and 28 new assets.
 *     Skips when the Command Center room already exists.
 *
 * Every serial number, plate number and price here is MADE UP (prices are
 * close to Malaysian list prices, so reports look believable).
 */

const COMMAND_CENTER = "Command Center";

/** Deterministic serial numbers, so every run makes the same ones. */
function serialMaker(seed) {
  let x = seed;
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
  return (prefix) => prefix + Array.from({ length: 8 }, () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return chars[Math.floor((x / 2147483648) * chars.length)];
  }).join("");
}

// ---------------------------------------------------------------------------
// A. Better details for existing assets
// ---------------------------------------------------------------------------
export async function fixDemoDetails(db, orgId, must) {
  const one = async (table, filter) => {
    let q = db.from(table).select("id").eq("organization_id", orgId);
    for (const [k, v] of Object.entries(filter)) q = q.eq(k, v);
    return must(await q.maybeSingle(), `find ${table}`)?.id ?? null;
  };
  const update = async (tag, values) => {
    must(await db.from("assets").update(values).eq("organization_id", orgId).eq("asset_tag", tag), `update ${tag}`);
  };

  // Categories: a useful life that makes sense (book value in the reports) and a short code.
  const laptop = await one("asset_categories", { name: "Laptop" });
  if (laptop) must(await db.from("asset_categories").update({ useful_life_months: 48, code: "LAP" }).eq("id", laptop), "laptop life");
  const motorcycle = await one("asset_categories", { name: "Company Motorcycle" });
  if (motorcycle) {
    must(await db.from("asset_categories").update({ useful_life_months: 60 }).eq("id", motorcycle), "motorcycle life");
    // Motorcycles get the same road fields as cars (plate number already exists).
    const existing = must(await db.from("custom_field_definitions").select("field_key").eq("category_id", motorcycle), "motorcycle fields");
    const keys = new Set(existing.map((f) => f.field_key));
    const extra = [
      { field_key: "road_tax_expiry", label: "Road tax expiry", field_type: "date", sort_order: 2 },
      { field_key: "mileage_km", label: "Mileage (km)", field_type: "number", sort_order: 3 },
    ].filter((f) => !keys.has(f.field_key))
      .map((f) => ({ ...f, organization_id: orgId, category_id: motorcycle, options: null, is_required: false }));
    if (extra.length) must(await db.from("custom_field_definitions").insert(extra), "motorcycle road fields");
  }

  // Perodua Bezza: was RM 400,000 (a typo); a Bezza 1.3 AV costs about RM 50,000.
  await update("AST-00016", {
    name: "Perodua Bezza 1.3 AV", purchase_cost: 49980, supplier: "Perodua Sales Sdn Bhd",
    serial_number: "PM2B200S0R0731845", warranty_expiry: "2031-04-30",
    custom_fields: { plate_no: "BQX 4821", mileage_km: 6240, road_tax_expiry: "2027-05-01" },
    notes: "Pool car for staff travel (book it with Administration).",
  });
  // Proton S70: had no price, date or details at all.
  await update("AST-00019", {
    name: "Proton S70 1.5T Executive", purchase_date: "2025-08-12", purchase_cost: 79800, supplier: "Proton Edar",
    serial_number: "PL1BS7GD5SB012964", warranty_expiry: "2030-08-12",
    custom_fields: { plate_no: "VPF 6157", mileage_km: 18930, road_tax_expiry: "2027-08-12" },
    notes: "Used by the management team.",
  });
  // Yamaha Y16ZR: the price was right, the model and road details were missing.
  const y16 = await one("models", { name: "Y16" });
  await update("AST-00020", {
    name: "Yamaha Y16ZR", model_id: y16, serial_number: "PMYUG1610S0428817", warranty_expiry: "2028-01-15",
    custom_fields: { plate_number: "BRK 3307", mileage_km: 4120, road_tax_expiry: "2027-01-15" },
    notes: "Dispatch motorcycle for documents and small parcels.",
  });
  // Projector: the supplier was a furniture shop.
  await update("AST-00015", { supplier: "Epson Malaysia Sdn Bhd" });
  // Generator: there is only one site (HQ), no project site.
  await update("AST-00012", { notes: "Standby generator for HQ: keeps the Server Room running during power cuts." });
  console.log("Fixed the details of 5 assets and 2 categories (prices, plates, road tax, suppliers, useful life).");
}

// ---------------------------------------------------------------------------
// B. Monitors, TVs and the Command Center
// ---------------------------------------------------------------------------
export async function loadCommandCenter(db, orgId, must) {
  const done = must(await db.from("locations").select("id").eq("organization_id", orgId).eq("name", COMMAND_CENTER), "check");
  if (done.length) {
    console.log("The Command Center, monitors and TVs are already loaded.");
    return;
  }

  // 1. Two new IT categories with their own fields.
  const cats = must(await db.from("asset_categories").insert([
    { organization_id: orgId, name: "Monitor", code: "MON", section: "it", useful_life_months: 60,
      description: "Computer monitors and operator screens" },
    { organization_id: orgId, name: "TV & video wall", code: "TV", section: "it", useful_life_months: 72,
      description: "TVs, display panels and video wall screens" },
  ]).select("id, name"), "categories");
  const cat = Object.fromEntries(cats.map((c) => [c.name, c.id]));
  const allCats = must(await db.from("asset_categories").select("id, name").eq("organization_id", orgId), "all categories");
  cat.Desktop = allCats.find((c) => c.name === "Desktop")?.id;
  const field = (category, key, label, type, order, options = null) =>
    ({ organization_id: orgId, category_id: cat[category], field_key: key, label, field_type: type, options, sort_order: order, is_required: false });
  must(await db.from("custom_field_definitions").insert([
    field("Monitor", "screen_size_inch", "Screen size (inch)", "number", 1),
    field("Monitor", "resolution", "Resolution", "text", 2),
    field("Monitor", "connections", "Connections", "text", 3),
    field("TV & video wall", "screen_size_inch", "Screen size (inch)", "number", 1),
    field("TV & video wall", "resolution", "Resolution", "text", 2),
    field("TV & video wall", "mounting", "Mounting", "text", 3),
  ]), "fields");

  // 2. Brands and models (Dell already exists, Samsung and LG are new).
  const brandRows = must(await db.from("brands").select("id, name").eq("organization_id", orgId), "brands");
  const brand = Object.fromEntries(brandRows.map((b) => [b.name, b.id]));
  for (const name of ["Samsung", "LG"].filter((n) => !brand[n])) {
    brand[name] = must(await db.from("brands").insert({ organization_id: orgId, name, sections: ["it"] }).select("id").single(), name).id;
  }
  const newModels = {
    Dell: ["P2423D", "P2723QE", "U2724D"],
    Samsung: ["VM55B-U", "QM75C", "QM55C"],
    LG: ["65UR640S"],
  };
  const modelRows = must(await db.from("models").insert(Object.entries(newModels).flatMap(([b, names]) =>
    names.map((name) => ({ organization_id: orgId, brand_id: brand[b], name })))).select("id, name"), "models");
  const allModels = must(await db.from("models").select("id, name").eq("organization_id", orgId), "all models");
  const model = Object.fromEntries([...allModels, ...modelRows].map((m) => [m.name, m.id]));

  // 3. The Command Center room at HQ.
  const hq = must(await db.from("locations").select("id").eq("organization_id", orgId).eq("name", "HQ Shah Alam").single(), "HQ").id;
  const ccId = must(await db.from("locations").insert({ organization_id: orgId, parent_id: hq, name: COMMAND_CENTER })
    .select("id").single(), "Command Center").id;
  const rooms = must(await db.from("locations").select("id, name").eq("organization_id", orgId), "rooms");
  const room = Object.fromEntries(rooms.map((r) => [r.name, r.id]));
  const depts = must(await db.from("departments").select("id, code").eq("organization_id", orgId), "departments");
  const dept = Object.fromEntries(depts.map((d) => [d.code, d.id]));

  const serial = serialMaker(20261223);
  const base = { organization_id: orgId, status: "available", requestable: false, assigned_employee_id: null };
  const monitor = (size, res, conn) => ({ screen_size_inch: size, resolution: res, connections: conn });
  const rows = [];
  const add = (count, row) => { for (let i = 0; i < count; i++) rows.push({ ...row, n: i + 1 }); };

  // Command Center: a 2 x 2 video wall, two big TVs, six operator screens and two workstations.
  add(4, { name: "Samsung 55\" video wall panel", c: "TV & video wall", b: "Samsung", m: "VM55B-U", cost: 9800,
    custom: { screen_size_inch: 55, resolution: "1920 x 1080", mounting: "Video wall bracket (2 x 2)" },
    room: COMMAND_CENTER, dept: "OPS", supplier: "Display Tech Solutions Sdn Bhd", bought: "2026-06-18", years: 3,
    notes: "Part of the 2 x 2 video wall (CCTV and network dashboards)." });
  add(2, { name: "Samsung 75\" display", c: "TV & video wall", b: "Samsung", m: "QM75C", cost: 12900,
    custom: { screen_size_inch: 75, resolution: "3840 x 2160 (4K)", mounting: "Wall mount" },
    room: COMMAND_CENTER, dept: "OPS", supplier: "Display Tech Solutions Sdn Bhd", bought: "2026-06-18", years: 3,
    notes: "Side screens: weather, news and incident board." });
  add(6, { name: "Dell 27\" 4K operator monitor", c: "Monitor", b: "Dell", m: "P2723QE", cost: 2199,
    custom: { screen_size_inch: 27, resolution: "3840 x 2160 (4K)", connections: "HDMI, DisplayPort, USB-C" },
    room: COMMAND_CENTER, dept: "OPS", supplier: "Tech Dynamic Sdn Bhd", bought: "2026-06-18", years: 3,
    notes: "Operator desk screen (three per workstation)." });
  add(2, { name: "Command Center operator workstation", c: "Desktop", b: "HP", m: "Z2 Tower G9 Workstation", cost: 8990,
    custom: { cpu: "Intel Core i7-13700", ram_gb: 32, storage: "1TB SSD", os_version: "Windows 11 Pro",
      antivirus: "Microsoft Defender for Endpoint", uniflow_setup: false },
    room: COMMAND_CENTER, dept: "OPS", supplier: "Compu Solutions Sdn Bhd", bought: "2026-06-18", years: 3,
    notes: "Drives three operator monitors and the video wall." });
  // Meeting room and reception TVs.
  add(1, { name: "LG 65\" meeting room TV", c: "TV & video wall", b: "LG", m: "65UR640S", cost: 3699,
    custom: { screen_size_inch: 65, resolution: "3840 x 2160 (4K)", mounting: "Wall mount" },
    room: "Meeting Room", dept: "ADM", supplier: "Senheng Electric (KL) Sdn Bhd", bought: "2025-11-04", years: 2,
    notes: "Used for presentations and video calls." });
  add(1, { name: "Samsung 55\" reception display", c: "TV & video wall", b: "Samsung", m: "QM55C", cost: 5490,
    custom: { screen_size_inch: 55, resolution: "3840 x 2160 (4K)", mounting: "Floor stand" },
    room: "Reception", dept: "CC", supplier: "Display Tech Solutions Sdn Bhd", bought: "2025-11-04", years: 3,
    notes: "Welcome screen and company videos." });
  // Spare monitors in the IT Store, open for asset requests.
  add(2, { name: "Dell 24\" monitor", c: "Monitor", b: "Dell", m: "P2423D", cost: 999,
    custom: monitor(24, "2560 x 1440 (QHD)", "HDMI, DisplayPort"),
    room: "IT Store", dept: "IT", supplier: "Tech Dynamic Sdn Bhd", bought: "2026-11-25", years: 3, requestable: true,
    notes: "Spare in the IT Store, open for asset requests." });
  add(2, { name: "Dell 27\" UltraSharp monitor", c: "Monitor", b: "Dell", m: "U2724D", cost: 2099,
    custom: monitor(27, "2560 x 1440 (QHD)", "HDMI, DisplayPort, USB-C hub"),
    room: "IT Store", dept: "IT", supplier: "Tech Dynamic Sdn Bhd", bought: "2026-11-25", years: 3, requestable: true,
    notes: "Spare in the IT Store, open for asset requests." });

  // A 24" monitor for every employee who works on a desktop (they had none).
  const desktops = must(await db.from("assets").select("assigned_employee_id, employee:employees(department_id, location_id)")
    .eq("organization_id", orgId).eq("category_id", cat.Desktop).not("assigned_employee_id", "is", null), "desktop users");
  const holders = [...new Map(desktops.map((d) => [d.assigned_employee_id, d.employee])).entries()];
  for (const [employeeId, employee] of holders) {
    rows.push({ name: "Dell 24\" monitor", c: "Monitor", b: "Dell", m: "P2423D", cost: 999,
      custom: monitor(24, "2560 x 1440 (QHD)", "HDMI, DisplayPort"),
      holder: employeeId, deptId: employee?.department_id, roomId: employee?.location_id,
      supplier: "Tech Dynamic Sdn Bhd", bought: "2025-03-10", years: 3, notes: "Second screen for the desktop." });
  }

  // Insert one by one, so the asset tags follow the order above.
  const created = [];
  for (const r of rows) {
    const row = {
      ...base,
      // Several of the same in one room are numbered: "Samsung 55\" video wall panel 1", "... 2".
      name: r.n && rows.filter((x) => x.name === r.name && x.room === r.room).length > 1 ? `${r.name} ${r.n}` : r.name,
      category_id: cat[r.c], brand_id: brand[r.b], model_id: model[r.m] ?? null,
      serial_number: serial(r.b === "Dell" ? "CN0" : r.b === "HP" ? "5CG" : r.b === "LG" ? "LG" : "SM"),
      status: r.holder ? "in_use" : "available", assigned_employee_id: r.holder ?? null, requestable: r.requestable ?? false,
      department_id: r.deptId ?? dept[r.dept] ?? null, location_id: r.roomId ?? room[r.room] ?? ccId,
      purchase_date: r.bought, purchase_cost: r.cost, supplier: r.supplier,
      warranty_expiry: `${Number(r.bought.slice(0, 4)) + r.years}${r.bought.slice(4)}`,
      custom_fields: r.custom, notes: r.notes,
    };
    created.push(must(await db.from("assets").insert(row).select("id, assigned_employee_id, location_id, purchase_date").single(), row.name));
  }
  // The hand-over of each new monitor to its user, in the relocation history.
  const handOvers = created.filter((a) => a.assigned_employee_id).map((a) => ({
    organization_id: orgId, asset_id: a.id, moved_at: a.purchase_date, from_employee_id: null,
    to_employee_id: a.assigned_employee_id, from_location_id: null, to_location_id: a.location_id,
    reason: "Issued to user after registration",
  }));
  if (handOvers.length) must(await db.from("asset_movements").insert(handOvers), "hand-overs");
  console.log(`Added the Command Center, 2 categories (Monitor, TV & video wall) and ${created.length} assets `
    + `(${handOvers.length} monitors handed to desktop users).`);
}
