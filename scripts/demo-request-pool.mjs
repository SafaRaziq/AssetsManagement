/**
 * Demo data, part 3 (2026-12-17): a pool of 20 spare computers that staff can
 * ask for on the Asset requests page: 10 laptops + 10 desktops, new in the
 * IT Store, status Available, with "Open for asset requests" ticked.
 * Called by scripts/load-demo-data.mjs (npm run db:demo) after part 2.
 *
 * Skips when the pool is already there (old tag MC/FA/CP/2026/501 exists).
 * Every serial number and price here is MADE UP.
 */

const MARKER = "MC/FA/CP/2026/501";

/** [category, brand, model, cpu, ram GB, storage, cost (RM)] */
const POOL = [
  ["Laptop", "Dell", "Latitude 5440", "Intel Core i7-1365U", 16, "512GB SSD", 5290],
  ["Laptop", "Dell", "Latitude 5440", "Intel Core i7-1365U", 16, "512GB SSD", 5290],
  ["Laptop", "Dell", "Latitude 3440", "Intel Core i5-1335U", 16, "512GB SSD", 3890],
  ["Laptop", "Dell", "Latitude 3440", "Intel Core i5-1335U", 16, "512GB SSD", 3890],
  ["Laptop", "HP", "ProBook 440 G10", "Intel Core i5-1335U", 16, "512GB SSD", 3790],
  ["Laptop", "HP", "ProBook 440 G10", "Intel Core i5-1335U", 16, "512GB SSD", 3790],
  ["Laptop", "HP", "EliteBook 840 G10", "Intel Core i7-1355U", 32, "1TB SSD", 6490],
  ["Laptop", "Lenovo", "ThinkPad E14 Gen 5", "AMD Ryzen 5 7530U", 16, "512GB SSD", 3550],
  ["Laptop", "Lenovo", "ThinkPad T14 Gen 4", "Intel Core i7-1365U", 32, "1TB SSD", 6190],
  ["Laptop", "Lenovo", "ThinkPad T14 Gen 4", "Intel Core i5-1345U", 16, "512GB SSD", 5190],
  ["Desktop", "Dell", "OptiPlex 7010", "Intel Core i5-13500", 16, "512GB SSD", 3450],
  ["Desktop", "Dell", "OptiPlex 7010", "Intel Core i5-13500", 16, "512GB SSD", 3450],
  ["Desktop", "Dell", "OptiPlex 7010", "Intel Core i5-13500", 16, "512GB SSD", 3450],
  ["Desktop", "Dell", "OptiPlex 7010", "Intel Core i5-13500", 16, "512GB SSD", 3450],
  ["Desktop", "Dell", "OptiPlex 7010", "Intel Core i7-13700", 32, "1TB SSD", 4290],
  ["Desktop", "Dell", "OptiPlex 7010", "Intel Core i7-13700", 32, "1TB SSD", 4290],
  ["Desktop", "Dell", "OptiPlex 7010", "Intel Core i5-13500", 8, "256GB SSD", 2990],
  ["Desktop", "HP", "Z2 Tower G9 Workstation", "Intel Core i7-13700", 32, "1TB SSD", 7890],
  ["Desktop", "HP", "Z2 Tower G9 Workstation", "Intel Core i7-13700", 32, "1TB SSD", 7890],
  ["Desktop", "HP", "Z2 Tower G9 Workstation", "Intel Core i9-13900", 64, "2TB SSD", 10990],
];

/** Deterministic serial numbers, so every run makes the same ones. */
function serialMaker(seed) {
  let x = seed;
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
  return (prefix) => prefix + Array.from({ length: 7 }, () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return chars[Math.floor((x / 2147483648) * chars.length)];
  }).join("");
}

export async function loadRequestPool(db, orgId, must) {
  const done = must(await db.from("assets").select("id").eq("organization_id", orgId).eq("old_tag", MARKER).limit(1), "check pool");
  if (done.length) {
    console.log("The spare computers for asset requests are already loaded.");
    return;
  }

  // Look up what the rows point to, by name.
  const [cats, brands, models, rooms, depts] = await Promise.all([
    db.from("asset_categories").select("id, name").eq("organization_id", orgId).in("name", ["Laptop", "Desktop"]),
    db.from("brands").select("id, name").eq("organization_id", orgId),
    db.from("models").select("id, name, brand_id").eq("organization_id", orgId),
    db.from("locations").select("id, name").eq("organization_id", orgId).eq("name", "IT Store"),
    db.from("departments").select("id, code").eq("organization_id", orgId).eq("code", "IT"),
  ]).then((results) => results.map((r, i) => must(r, ["categories", "brands", "models", "rooms", "departments"][i])));

  const cat = Object.fromEntries(cats.map((c) => [c.name, c.id]));
  const brand = Object.fromEntries(brands.map((b) => [b.name, b.id]));
  const modelId = (b, m) => models.find((x) => x.brand_id === brand[b] && x.name === m)?.id ?? null;
  const store = rooms[0]?.id ?? null;
  const it = depts[0]?.id ?? null;
  if (!cat.Laptop || !cat.Desktop) {
    console.log("Skipped the spare computers: the Laptop / Desktop categories are missing.");
    return;
  }

  const serial = serialMaker(20261217);
  const rows = POOL.map(([c, b, m, cpu, ram, storage, cost], i) => ({
    organization_id: orgId,
    name: `${c} ${b} ${m}`,
    category_id: cat[c],
    brand_id: brand[b] ?? null,
    model_id: modelId(b, m),
    old_tag: `MC/FA/CP/2026/${501 + i}`,
    serial_number: serial(b === "Dell" ? "D" : b === "HP" ? "5CG" : "PF"),
    status: "available",
    requestable: true,
    department_id: it,
    location_id: store,
    purchase_date: "2026-11-25",
    purchase_cost: cost,
    supplier: b === "HP" ? "Compu Solutions Sdn Bhd" : "Tech Dynamic Sdn Bhd",
    warranty_expiry: "2029-11-25",
    custom_fields: {
      cpu, ram_gb: ram, storage, os_version: "Windows 11 Pro",
      antivirus: "Microsoft Defender for Endpoint", uniflow_setup: false,
    },
    notes: "Spare in the IT Store, open for asset requests.",
  }));
  // One by one, so the asset tags follow the order above.
  for (const row of rows) must(await db.from("assets").insert(row), row.name);
  console.log(`Added ${rows.length} spare computers (10 laptops, 10 desktops) open for asset requests.`);
}
