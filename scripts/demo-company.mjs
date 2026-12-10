/**
 * Demo data, part 2: grows the demo company to 30 employees, with the IT
 * infrastructure, office furniture & fittings and disposals of a real office.
 * Called by scripts/load-demo-data.mjs (npm run db:demo) after part 1.
 *
 * Every step checks first and only adds what is missing, so running it twice
 * (or on a database where someone already added data by hand) is safe.
 * Every person, serial number and price here is MADE UP.
 */

/** Deterministic "random" numbers, so every run makes the same serial numbers. */
function seeded(seed) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}
const rand = seeded(20261210);
const pick = (list) => list[Math.floor(rand() * list.length)];
const serial = (prefix, length = 7) =>
  prefix + Array.from({ length }, () => pick("ABCDEFGHJKLMNPQRSTUVWXYZ0123456789".split(""))).join("");
const pad = (n, size = 3) => String(n).padStart(size, "0");
const addYears = (date, years) => `${Number(date.slice(0, 4)) + years}${date.slice(4)}`;

/**
 * The 30 people of the company. EMP-001 … EMP-012 come from part 1; the rest
 * are added here (a staff number that already exists is skipped, so a person
 * entered by hand keeps their record).
 * [staff no, name, job title, department code, room]
 */
const NEW_PEOPLE = [
  ["EMP-013", "Hakim Firdaus bin Azman", "IT Executive", "IT", "Open office"],
  ["EMP-014", "Wong Jia Hui", "Network Engineer", "IT", "Server Room"],
  ["EMP-015", "Mohd Faizal bin Rahman", "IT Support Technician", "IT", "IT Store"],
  ["EMP-016", "Kavitha a/p Muniandy", "Senior Accountant", "FIN", "Open office"],
  ["EMP-017", "Nor Azlina binti Ismail", "HR Manager", "HR", "Open office"],
  ["EMP-018", "Ahmad Zulhilmi bin Hassan", "HR Assistant", "HR", "Open office"],
  ["EMP-019", "Ong Boon Keat", "Senior Engineer", "ENG", "Open office"],
  ["EMP-020", "Nurul Izzati binti Rosli", "Design Engineer", "ENG", "Open office"],
  ["EMP-021", "Ravi a/l Krishnan", "Quantity Surveyor", "ENG", "Open office"],
  ["EMP-022", "Syazwan bin Kamarudin", "Draughtsman", "ENG", "Open office"],
  ["EMP-023", "Rosnah binti Abdullah", "Managing Director", "ADM", "Open office"],
  ["EMP-024", "Lee Hui Min", "Receptionist", "ADM", "Reception"],
  ["EMP-025", "Mohd Amirul bin Saad", "Logistics Executive", "OPS", "Open office"],
  ["EMP-026", "Teo Chee Keong", "Storekeeper", "OPS", "IT Store"],
  ["EMP-027", "Aina Sofea binti Mazlan", "Operations Executive", "OPS", "Open office"],
  ["EMP-028", "Daniel Lim Kok Leong", "Corporate Communications Manager", "CC", "Open office"],
  ["EMP-029", "Nabila binti Hashim", "Marketing Executive", "CC", "Open office"],
  ["EMP-030", "Jason Tan Wei Ming", "Graphic Designer", "CC", "Open office"],
];

/** Who gets which computer: [staff no, category, brand, model, cpu, ram GB, storage]. */
const COMPUTERS = [
  ["EMP-002", "Laptop", "HP", "EliteBook 840 G10", "Intel Core i7-1355U", 16, "1TB SSD"],
  ["EMP-003", "Laptop", "Dell", "Latitude 3440", "Intel Core i5-1335U", 16, "512GB SSD"],
  ["EMP-006", "Laptop", "Dell", "Latitude 3440", "Intel Core i5-1335U", 16, "512GB SSD"],
  ["EMP-007", "Desktop", "Dell", "OptiPlex 7010", "Intel Core i5-13500", 16, "512GB SSD"],
  ["EMP-011", "Laptop", "Lenovo", "ThinkPad E14 Gen 5", "AMD Ryzen 5 7530U", 16, "512GB SSD"],
  ["EMP-013", "Laptop", "Dell", "Latitude 5440", "Intel Core i7-1365U", 32, "1TB SSD"],
  ["EMP-014", "Laptop", "Lenovo", "ThinkPad T14 Gen 4", "Intel Core i7-1365U", 32, "1TB SSD"],
  ["EMP-015", "Laptop", "Dell", "Latitude 3440", "Intel Core i5-1335U", 16, "512GB SSD"],
  ["EMP-016", "Laptop", "HP", "ProBook 440 G10", "Intel Core i5-1335U", 16, "512GB SSD"],
  ["EMP-017", "Laptop", "HP", "EliteBook 840 G10", "Intel Core i7-1355U", 16, "1TB SSD"],
  ["EMP-018", "Desktop", "Dell", "OptiPlex 7010", "Intel Core i5-13500", 16, "512GB SSD"],
  ["EMP-019", "Laptop", "Dell", "Latitude 5440", "Intel Core i7-1365U", 32, "1TB SSD"],
  ["EMP-020", "Desktop", "HP", "Z2 Tower G9 Workstation", "Intel Core i7-13700", 32, "1TB SSD"],
  ["EMP-021", "Laptop", "Lenovo", "ThinkPad E14 Gen 5", "AMD Ryzen 5 7530U", 16, "512GB SSD"],
  ["EMP-022", "Desktop", "HP", "Z2 Tower G9 Workstation", "Intel Core i7-13700", 32, "1TB SSD"],
  ["EMP-023", "Laptop", "Lenovo", "ThinkPad X1 Carbon Gen 11", "Intel Core i7-1365U", 32, "1TB SSD"],
  ["EMP-024", "Desktop", "Dell", "OptiPlex 7010", "Intel Core i5-13500", 8, "256GB SSD"],
  ["EMP-025", "Laptop", "HP", "ProBook 440 G10", "Intel Core i5-1335U", 16, "512GB SSD"],
  ["EMP-026", "Desktop", "Dell", "OptiPlex 7010", "Intel Core i5-13500", 8, "256GB SSD"],
  ["EMP-027", "Laptop", "HP", "ProBook 440 G10", "Intel Core i5-1335U", 16, "512GB SSD"],
  ["EMP-028", "Laptop", "Dell", "Latitude 5440", "Intel Core i7-1365U", 16, "512GB SSD"],
  ["EMP-029", "Laptop", "HP", "ProBook 440 G10", "Intel Core i5-1335U", 16, "512GB SSD"],
  ["EMP-030", "Laptop", "Apple", "MacBook Pro 14 M3", "Apple M3 Pro", 18, "512GB SSD"],
];

/** New categories (created only if missing). */
const CATEGORIES = [
  { name: "Server", code: "SRV", section: "it", useful_life_months: 60, description: "Servers and network storage (NAS)" },
  { name: "Router & firewall", code: "RTR", section: "it", useful_life_months: 60, description: "Internet routers and firewalls" },
  { name: "Network switch", code: "SWT", section: "it", useful_life_months: 72, description: "LAN switches" },
  { name: "Wi-Fi access point", code: "WAP", section: "it", useful_life_months: 60, description: "Wireless access points" },
  { name: "Work desk", code: "DSK-F", section: "furniture", useful_life_months: 120, description: "Staff work desks" },
  { name: "Office chair", code: "CHR", section: "furniture", useful_life_months: 84, description: "Ergonomic and task chairs" },
  { name: "Meeting table", code: "MTB", section: "furniture", useful_life_months: 120, description: "Meeting and discussion tables" },
  { name: "Filing cabinet", code: "FCB", section: "furniture", useful_life_months: 120, description: "Steel filing cabinets" },
  { name: "Storage shelf", code: "SHF", section: "furniture", useful_life_months: 120, description: "Racks, shelves and bookcases" },
  { name: "Sofa", code: "SOF", section: "furniture", useful_life_months: 96, description: "Waiting area sofas" },
  { name: "Air conditioner", code: "AC", section: "furniture", useful_life_months: 96, description: "Split and cassette air conditioners" },
];

/** Extra fields for the new categories: [category, key, label, type]. */
const FIELDS = [
  ["Server", "cpu", "CPU", "text"], ["Server", "ram_gb", "RAM (GB)", "number"], ["Server", "storage", "Storage", "text"],
  ["Server", "os_version", "Operating system", "text"], ["Server", "ip_address", "IP address", "text"],
  ["Router & firewall", "ip_address", "IP address", "text"], ["Router & firewall", "firmware", "Firmware version", "text"],
  ["Network switch", "ip_address", "IP address", "text"], ["Network switch", "ports", "Number of ports", "number"],
  ["Wi-Fi access point", "ip_address", "IP address", "text"], ["Wi-Fi access point", "ssid", "Wi-Fi name (SSID)", "text"],
  ["Air conditioner", "horsepower", "Capacity (HP)", "number"], ["Air conditioner", "refrigerant", "Refrigerant", "text"],
];

/** Brands and models (created only if missing) and the sections they belong to. */
const BRANDS = {
  Dell: { sections: ["it"], models: ["Latitude 3440", "Latitude 5440", "OptiPlex 7010", "PowerEdge R650xs", "PowerEdge T350"] },
  HP: { sections: ["it", "office_equipment"], models: ["EliteBook 840 G10", "ProBook 440 G10", "Z2 Tower G9 Workstation"] },
  Lenovo: { sections: ["it"], models: ["ThinkPad E14 Gen 5", "ThinkPad T14 Gen 4", "ThinkPad X1 Carbon Gen 11"] },
  Apple: { sections: ["it"], models: ["MacBook Pro 14 M3"] },
  Synology: { sections: ["it"], models: ["DiskStation DS1522+"] },
  Fortinet: { sections: ["it"], models: ["FortiGate 60F"] },
  MikroTik: { sections: ["it"], models: ["RB5009UG+S+IN"] },
  Cisco: { sections: ["it"], models: ["Catalyst 1000-24P"] },
  Ubiquiti: { sections: ["it"], models: ["UniFi Switch 24 PoE", "UniFi U6 Pro"] },
  Daikin: { sections: ["furniture"], models: ["FTKF35C (1.5 HP)", "FTKF50C (2.0 HP)", "FCF100C cassette (4.0 HP)"] },
  Panasonic: { sections: ["furniture"], models: ["CS-PU12XKH (1.5 HP)"] },
};

export async function growCompany(db, orgId, must) {
  const done = must(await db.from("employees").select("id").eq("organization_id", orgId).eq("staff_no", "EMP-030"), "check EMP-030");
  if (done.length) {
    console.log("The 30-employee company is already loaded.");
    return;
  }
  console.log("Growing the company to 30 employees…");

  // --- Master data that may be missing --------------------------------------
  const deptRows = must(await db.from("departments").select("id, code, name").eq("organization_id", orgId), "departments");
  if (!deptRows.some((d) => d.code === "CC")) {
    deptRows.push(must(await db.from("departments")
      .insert({ organization_id: orgId, name: "Corporate Communications", code: "CC" }).select("id, code, name").single(), "CC"));
  }
  const dept = Object.fromEntries(deptRows.map((d) => [d.code, d.id]));

  const hq = must(await db.from("locations").select("id").eq("organization_id", orgId)
    .eq("name", "HQ Shah Alam").is("parent_id", null).single(), "HQ Shah Alam").id;
  let rooms = must(await db.from("locations").select("id, name").eq("organization_id", orgId).eq("parent_id", hq), "rooms");
  const missingRooms = ["Open office", "IT Store", "Server Room", "Reception", "Meeting Room"]
    .filter((n) => !rooms.some((r) => r.name === n));
  if (missingRooms.length) {
    rooms = rooms.concat(must(await db.from("locations")
      .insert(missingRooms.map((name) => ({ organization_id: orgId, parent_id: hq, name }))).select("id, name"), "new rooms"));
  }
  const room = { "HQ Shah Alam": hq, ...Object.fromEntries(rooms.map((r) => [r.name, r.id])) };

  // The old demo category "Office furniture" becomes "Office chair" (it only held a chair).
  await db.from("asset_categories").update({ name: "Office chair", code: "CHR", description: "Ergonomic and task chairs" })
    .eq("organization_id", orgId).eq("name", "Office furniture");
  let cats = must(await db.from("asset_categories").select("id, name").eq("organization_id", orgId), "categories");
  const newCats = CATEGORIES.filter((c) => !cats.some((x) => x.name === c.name));
  if (newCats.length) {
    cats = cats.concat(must(await db.from("asset_categories")
      .insert(newCats.map((c) => ({ organization_id: orgId, ...c }))).select("id, name"), "new categories"));
  }
  const cat = Object.fromEntries(cats.map((c) => [c.name, c.id]));

  const existingFields = must(await db.from("custom_field_definitions").select("category_id, field_key")
    .eq("organization_id", orgId), "fields");
  const fieldRows = FIELDS
    .filter(([c, key]) => !existingFields.some((f) => f.category_id === cat[c] && f.field_key === key))
    .map(([c, key, label, type], i) => ({
      organization_id: orgId, category_id: cat[c], field_key: key, label, field_type: type,
      options: null, is_required: false, sort_order: i + 1,
    }));
  if (fieldRows.length) must(await db.from("custom_field_definitions").insert(fieldRows), "new fields");

  let brands = must(await db.from("brands").select("id, name, sections").eq("organization_id", orgId), "brands");
  for (const [name, info] of Object.entries(BRANDS)) {
    const found = brands.find((b) => b.name === name);
    if (!found) {
      brands.push(must(await db.from("brands").insert({ organization_id: orgId, name, sections: info.sections })
        .select("id, name, sections").single(), `brand ${name}`));
    }
  }
  const brand = Object.fromEntries(brands.map((b) => [b.name, b.id]));
  let models = must(await db.from("models").select("id, name, brand_id").eq("organization_id", orgId), "models");
  const newModels = Object.entries(BRANDS).flatMap(([b, info]) => info.models
    .filter((m) => !models.some((x) => x.name === m && x.brand_id === brand[b]))
    .map((m) => ({ organization_id: orgId, brand_id: brand[b], name: m })));
  if (newModels.length) models = models.concat(must(await db.from("models").insert(newModels).select("id, name, brand_id"), "new models"));
  const model = (b, m) => models.find((x) => x.name === m && x.brand_id === brand[b])?.id ?? null;

  // --- People ----------------------------------------------------------------
  const existingEmp = must(await db.from("employees").select("staff_no").eq("organization_id", orgId), "employees");
  const toAdd = NEW_PEOPLE.filter(([no]) => !existingEmp.some((e) => e.staff_no === no));
  if (toAdd.length) {
    must(await db.from("employees").insert(toAdd.map(([no, name, job, d, r], i) => ({
      organization_id: orgId, staff_no: no, full_name: name, job_title: job,
      department_id: dept[d], location_id: room[r],
      email: `${name.split(" ")[0].toLowerCase()}.${no.slice(-3)}@example.com`,
      phone: `013-${4100 + i * 137} ${5200 + i * 41}`,
    }))), "new employees");
  }
  const people = must(await db.from("employees").select("id, staff_no, full_name, job_title, department_id, location_id")
    .eq("organization_id", orgId), "all employees");
  const person = Object.fromEntries(people.map((p) => [p.staff_no, p]));

  // --- Assets ----------------------------------------------------------------
  // [name, category, brand, model, old tag, serial, holder staff no, department code, room, bought, cost, supplier, warranty years, custom, notes]
  const items = [];
  const add = (row) => items.push(row);

  // 1. A computer for everyone who needs one.
  COMPUTERS.forEach(([no, c, b, m, cpu, ram, storage], i) => {
    if (!person[no]) return;
    const bought = pick(["2024-03-18", "2024-09-02", "2025-01-15", "2025-08-11", "2026-02-09"]);
    add([`${c} ${b} ${m}`, c, b, m, `MC/FA/CP/${bought.slice(0, 4)}/${pad(20 + i)}-1`, serial(b === "Apple" ? "C02" : "", 8),
      no, null, null, bought, c === "Desktop" ? (m.startsWith("Z2") ? 7900 : 3100) : b === "Apple" ? 9499 : m.includes("X1") ? 8299 : 4100 + Math.round(rand() * 15) * 100,
      b === "HP" ? "Compu Solutions Sdn Bhd" : "Tech Dynamic Sdn Bhd", 3,
      { cpu, ram_gb: ram, storage, os_version: b === "Apple" ? null : "Windows 11 Pro", antivirus: "Microsoft Defender for Endpoint",
        last_patch_date: "2026-11-20", uniflow_setup: c === "Desktop" }, null]);
  });

  // 2. IT infrastructure: servers, internet, network and Wi-Fi.
  const net = (ip, extra = {}) => ({ ip_address: ip, ...extra });
  add(["File & domain server", "Server", "Dell", "PowerEdge R650xs", "MC/FA/NW/2024/001", serial("SRV"), null, "IT", "Server Room", "2024-03-11", 28900, "Tech Dynamic Sdn Bhd", 5,
    { cpu: "2x Intel Xeon Silver 4310", ram_gb: 128, storage: "4x 1.2TB SAS RAID 10", os_version: "Windows Server 2022", ip_address: "10.10.1.10" }, "Active Directory, file shares and print server."]);
  add(["Backup server", "Server", "Dell", "PowerEdge T350", "MC/FA/NW/2024/002", serial("SRV"), null, "IT", "Server Room", "2024-03-11", 12400, "Tech Dynamic Sdn Bhd", 5,
    { cpu: "Intel Xeon E-2336", ram_gb: 32, storage: "4x 4TB SATA RAID 5", os_version: "Windows Server 2022", ip_address: "10.10.1.11" }, "Nightly Veeam backups."]);
  add(["NAS storage", "Server", "Synology", "DiskStation DS1522+", "MC/FA/NW/2025/003", serial("2240"), null, "IT", "Server Room", "2025-04-07", 6800, "Compu Solutions Sdn Bhd", 3,
    { cpu: "AMD Ryzen R1600", ram_gb: 8, storage: "5x 8TB HDD SHR", os_version: "DSM 7.2", ip_address: "10.10.1.20" }, "Off-server copy of the backups."]);
  add(["Main firewall", "Router & firewall", "Fortinet", "FortiGate 60F", "MC/FA/NW/2024/004", serial("FGT60F"), null, "IT", "Server Room", "2024-03-11", 4200, "Tech Dynamic Sdn Bhd", 3,
    net("10.10.1.1", { firmware: "FortiOS 7.4.5" }), "Licence (UTP bundle) renewed every March."]);
  add(["Backup internet router", "Router & firewall", "MikroTik", "RB5009UG+S+IN", "MC/FA/NW/2024/005", serial("HE"), null, "IT", "Server Room", "2024-03-11", 1150, "Tech Dynamic Sdn Bhd", 1,
    net("10.10.1.2", { firmware: "RouterOS 7.16" }), "Second internet line (failover)."]);
  ["Server Room", "Open office"].forEach((r, i) =>
    add([`Core switch ${i + 1}`, "Network switch", "Cisco", "Catalyst 1000-24P", `MC/FA/NW/2024/${pad(6 + i)}`, serial("FOC"), null, "IT", r, "2024-03-11", 3600, "Tech Dynamic Sdn Bhd", 3,
      net(`10.10.1.${3 + i}`, { ports: 24 }), null]));
  add(["PoE switch (Wi-Fi)", "Network switch", "Ubiquiti", "UniFi Switch 24 PoE", "MC/FA/NW/2024/008", serial("F4E2"), null, "IT", "Open office", "2024-03-11", 1900, "Compu Solutions Sdn Bhd", 2,
    net("10.10.1.5", { ports: 24 }), "Powers the office Wi-Fi access points."]);
  [["Open office", "A"], ["Open office", "B"], ["Open office", "C"], ["Open office", "D"], ["Reception", ""], ["Meeting Room", ""]].forEach(([r, x], i) =>
    add([`Wi-Fi access point ${r}${x ? ` ${x}` : ""}`, "Wi-Fi access point", "Ubiquiti", "UniFi U6 Pro", `MC/FA/NW/2024/${pad(9 + i)}`, serial("E063"), null, "IT", r, "2024-03-11", 790, "Compu Solutions Sdn Bhd", 2,
      net(`10.10.20.${11 + i}`, { ssid: r === "Reception" || r === "Meeting Room" ? "Office-Guest / Office-Staff" : "Office-Staff" }), null]));

  // 3. Office furniture & fittings: a desk and a chair for every person.
  let desk = 0, chair = 0;
  for (const p of people.sort((a, b) => a.staff_no.localeCompare(b.staff_no))) {
    if (!p.staff_no || p.staff_no > "EMP-030") continue;
    const manager = /Manager|Director/.test(p.job_title ?? "");
    desk += 1;
    add([manager ? "Executive L-shaped desk" : "Work desk 1400 x 700", "Work desk", null, null, `MC/FA/FF/2024/${pad(desk)}`, null, p.staff_no, null, null,
      "2024-03-04", manager ? 1850 : 690, "Office Furniture Hub", 2, {}, null]);
    // Siti Hajar (EMP-007) already has the ergonomic chair from part 1.
    if (p.staff_no === "EMP-007") continue;
    chair += 1;
    add([manager ? "Ergonomic high-back chair" : "Ergonomic mesh chair", "Office chair", null, null, `MC/FA/FF/2024/${pad(100 + chair)}`, null, p.staff_no, null, null,
      "2024-03-04", manager ? 1290 : 890, "Office Furniture Hub", 5, {}, null]);
  }
  add(["Meeting table 8-seater", "Meeting table", null, null, "MC/FA/FF/2024/201", null, null, "ADM", "Meeting Room", "2024-03-04", 3200, "Office Furniture Hub", 2, {}, "With built-in power and HDMI box."]);
  add(["Discussion table 4-seater", "Meeting table", null, null, "MC/FA/FF/2024/202", null, null, "ENG", "Open office", "2024-03-04", 1100, "Office Furniture Hub", 2, {}, null]);
  [["FIN", "Open office"], ["FIN", "Open office"], ["HR", "Open office"], ["HR", "Open office"], ["ADM", "Open office"], ["ENG", "Open office"]].forEach(([d, r], i) =>
    add(["Steel filing cabinet 4-drawer", "Filing cabinet", null, null, `MC/FA/FF/2024/${pad(211 + i)}`, null, null, d, r, "2024-03-04", 780, "Office Furniture Hub", 2, {},
      d === "HR" ? "Lockable: personnel files." : null]));
  add(["Old steel filing cabinet 3-drawer", "Filing cabinet", null, null, "MC/FA/FF/2016/031", null, null, "ADM", "IT Store", "2016-05-20", 520, "Office Furniture Hub", 1, {}, "Rusty, drawers jam. Kept in the store."]);
  [["IT Store", "Steel boltless rack 5-tier"], ["IT Store", "Steel boltless rack 5-tier"], ["Open office", "Bookshelf 2-door"], ["Open office", "Bookshelf 2-door"]].forEach(([r, n], i) =>
    add([n, "Storage shelf", null, null, `MC/FA/FF/2024/${pad(221 + i)}`, null, null, r === "IT Store" ? "IT" : r === "Open office" ? "ADM" : "ENG", r, "2024-03-04", n.startsWith("Steel") ? 350 : 560, "Office Furniture Hub", 1, {}, null]));
  add(["Waiting area sofa 3-seater", "Sofa", null, null, "MC/FA/FF/2024/231", null, null, "ADM", "Reception", "2024-03-04", 1900, "Office Furniture Hub", 2, {}, null]);
  add(["Waiting area sofa 2-seater", "Sofa", null, null, "MC/FA/FF/2024/232", null, null, "ADM", "Reception", "2024-03-04", 1400, "Office Furniture Hub", 2, {}, null]);
  // Rooms with several units call them A, B, C…
  const acCount = {};
  [["Open office", "Daikin", "FTKF50C (2.0 HP)", 2, 3350], ["Open office", "Daikin", "FTKF50C (2.0 HP)", 2, 3350], ["Open office", "Daikin", "FTKF50C (2.0 HP)", 2, 3350],
   ["Open office", "Daikin", "FTKF50C (2.0 HP)", 2, 3350], ["Reception", "Panasonic", "CS-PU12XKH (1.5 HP)", 1.5, 2300], ["Server Room", "Daikin", "FTKF35C (1.5 HP)", 1.5, 2650],
   ["Server Room", "Daikin", "FTKF35C (1.5 HP)", 1.5, 2650], ["Meeting Room", "Daikin", "FCF100C cassette (4.0 HP)", 4, 7800]].forEach(([r, b, m, hp, cost], i) => {
    acCount[r] = (acCount[r] ?? 0) + 1;
    const letter = ["Open office", "Server Room"].includes(r) ? ` ${"ABCD"[acCount[r] - 1]}` : "";
    add([`Air conditioner ${r}${letter}`, "Air conditioner", b, m, `MC/FA/FF/2024/${pad(241 + i)}`, serial(b === "Daikin" ? "E" : "P"),
      null, "ADM", r, "2024-02-26", cost, "Cool Breeze Aircond Services", 5, { horsepower: hp, refrigerant: "R32" },
      r === "Server Room" ? "Runs 24/7, two units take turns." : null]);
  });

  const rows = items.map(([name, c, b, m, oldTag, sn, holder, d, r, bought, cost, supplier, warrantyYears, custom, notes]) => {
    const p = holder ? person[holder] : null;
    return {
      organization_id: orgId, name, category_id: cat[c], brand_id: b ? brand[b] : null, model_id: b && m ? model(b, m) : null,
      old_tag: oldTag, serial_number: sn, status: p ? "in_use" : "available", assigned_employee_id: p?.id ?? null,
      department_id: d ? dept[d] : p?.department_id ?? null, location_id: r ? room[r] : p?.location_id ?? hq,
      purchase_date: bought, purchase_cost: cost, supplier, warranty_expiry: addYears(bought, warrantyYears),
      custom_fields: Object.fromEntries(Object.entries(custom).filter(([, v]) => v !== null)), notes,
    };
  });
  // One by one, so the asset tags follow the order above.
  const created = [];
  for (const row of rows) {
    created.push(must(await db.from("assets").insert(row).select("id, assigned_employee_id, location_id, purchase_date").single(), row.name));
  }
  // First hand-over of every held asset, in the relocation history.
  const handOvers = created.filter((a) => a.assigned_employee_id).map((a) => ({
    organization_id: orgId, asset_id: a.id, moved_at: a.purchase_date, from_employee_id: null,
    to_employee_id: a.assigned_employee_id, from_location_id: null, to_location_id: a.location_id,
    reason: "Issued to user after registration",
  }));
  if (handOvers.length) must(await db.from("asset_movements").insert(handOvers), "hand-overs");
  console.log(`Added ${toAdd.length} employees and ${created.length} assets (${desk} desks, ${chair} chairs, IT infrastructure, fittings).`);

  // A few maintenance jobs for the new assets (service reminders on the Maintenance page).
  const byName = (n) => created[rows.findIndex((r) => r.name === n)]?.id;
  const jobs = [
    [byName("Air conditioner Server Room A"), "scheduled", "completed", "Quarterly aircond servicing", "Cool Breeze Aircond Services", 180, "2026-09-15", "2026-09-15", "2026-09-15", "2026-12-15"],
    [byName("Air conditioner Server Room B"), "scheduled", "completed", "Quarterly aircond servicing", "Cool Breeze Aircond Services", 180, "2026-09-15", "2026-09-15", "2026-09-15", "2026-12-15"],
    [byName("Air conditioner Meeting Room"), "repair", "in_progress", "Water leaking from the cassette", "Cool Breeze Aircond Services", null, null, "2026-12-08", null, null],
    [byName("File & domain server"), "repair", "completed", "Replace failed RAID disk", "Tech Dynamic Sdn Bhd", 0, null, "2026-07-02", "2026-07-03", null],
    [byName("Main firewall"), "scheduled", "scheduled", "FortiGate licence renewal", "Tech Dynamic Sdn Bhd", null, "2027-03-01", null, null, null],
  ].filter(([id]) => id);
  must(await db.from("maintenance_records").insert(jobs.map(([asset_id, type, status, title, vendor, cost, planned, started, finished, nextDue]) => ({
    organization_id: orgId, asset_id, type, status, title, vendor, cost, description: null,
    scheduled_date: planned, started_on: started, completed_on: finished, next_due_date: nextDue,
  }))), "new maintenance jobs");
  console.log(`Added ${jobs.length} maintenance jobs.`);
}

/**
 * Demo disposals (Phase 6), only if there are none yet:
 *   - the old HP laptop: already disposed (a completed request = its history)
 *   - the Dell Latitude 3420 in repair: waiting for approval
 *   - the old rusty filing cabinet: approved, waiting to be scrapped
 * Requested by the ICT Officer and reviewed by the Owner, like the real workflow.
 */
export async function loadDisposals(db, orgId, must) {
  const any = must(await db.from("disposal_requests").select("id").eq("organization_id", orgId).limit(1), "check disposals");
  if (any.length) {
    console.log("Demo disposals are already loaded.");
    return;
  }
  const members = must(await db.from("organization_members").select("user_id, role").eq("organization_id", orgId), "members");
  const owner = members.find((m) => m.role === "owner")?.user_id ?? null;
  const ictProfile = must(await db.from("profiles").select("id").eq("email", "ict.officer@example.com"), "ICT officer");
  const ict = ictProfile[0]?.id ?? owner;
  const assets = must(await db.from("assets").select("id, name, serial_number, status, old_tag").eq("organization_id", orgId), "assets");
  const find = (test) => assets.find(test);

  const oldHp = find((a) => a.serial_number === "5CD1087TRW");
  const latitude = find((a) => a.serial_number === "3BTN8M2");
  const cabinet = find((a) => a.old_tag === "MC/FA/FF/2016/031");

  const rows = [];
  if (oldHp) rows.push({
    asset_id: oldHp.id, method: "written_off", reason: "Battery swollen, unsafe to use. Model is 6 years old.", estimated_value: 0,
    status: "completed", requested_by: ict, reviewed_by: owner, reviewed_at: "2026-06-03T02:00:00Z", review_notes: "Approved. Send the battery for e-waste.",
    disposed_on: "2026-06-10", disposal_value: 0, disposal_notes: "Written off in the June stock-take.", completed_by: ict, created_at: "2026-06-02T03:00:00Z",
  });
  if (latitude) rows.push({
    asset_id: latitude.id, method: "recycled", reason: "Keyboard and hinge broken; the repair quote (RM 650) is more than the laptop is worth.", estimated_value: 0,
    status: "pending", requested_by: ict, created_at: "2026-12-09T01:30:00Z",
  });
  if (cabinet) rows.push({
    asset_id: cabinet.id, method: "scrapped", reason: "Rusty and the drawers jam. Replaced by the new 4-drawer cabinets.", estimated_value: 30,
    status: "approved", requested_by: ict, reviewed_by: owner, reviewed_at: "2026-12-05T06:00:00Z", review_notes: "OK. Ask the scrap dealer to collect it with the old partitions.",
    created_at: "2026-12-04T02:15:00Z",
  });
  // Same keys on every row (missing keys would be sent as NULL anyway).
  const keys = ["asset_id", "method", "reason", "estimated_value", "status", "requested_by", "reviewed_by", "reviewed_at", "review_notes",
    "disposed_on", "disposal_value", "disposal_notes", "completed_by", "created_at"];
  must(await db.from("disposal_requests").insert(rows.map((r) => ({
    organization_id: orgId, ...Object.fromEntries(keys.map((k) => [k, r[k] ?? null])),
  }))), "disposal requests");

  // The completed request makes "Disposed" allowed for the old HP (database guard).
  if (oldHp && oldHp.status !== "disposed") {
    must(await db.from("assets").update({ status: "disposed", assigned_employee_id: null }).eq("id", oldHp.id), "dispose old HP");
  }
  console.log(`Added ${rows.length} disposal requests.`);
}
