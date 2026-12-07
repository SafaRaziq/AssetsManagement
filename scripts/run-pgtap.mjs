/**
 * Runs the pgTAP security tests (supabase/tests/database/*.test.sql) WITHOUT Docker.
 *
 *   npm run db:test:remote
 *
 * `supabase test db` needs Docker. This script instead sends each test file
 * straight to the database in SUPABASE_DB_URL (from .env.local) and prints
 * the failed checks. Every test file starts with BEGIN and ends with ROLLBACK,
 * so all test users and rows disappear again: real data is never changed.
 */
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";

const TEST_DIR = "supabase/tests/database";
if (!process.env.SUPABASE_DB_URL) {
  console.error("SUPABASE_DB_URL is missing in .env.local (see .env.example).");
  process.exit(1);
}
// Run the files given on the command line, or every *.test.sql file in order.
const files = process.argv.length > 2
  ? process.argv.slice(2)
  : readdirSync(TEST_DIR).filter((f) => f.endsWith(".test.sql")).sort().map((f) => `${TEST_DIR}/${f}`);

let failed = 0, total = 0;
for (const file of files) {
  const client = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
  await client.connect();
  console.log(`# ${file.split(/[\\/]/).pop()}`);
  try {
    const results = await client.query(readFileSync(file, "utf8"));
    for (const r of [].concat(results)) {
      for (const row of r.rows ?? []) {
        for (const v of Object.values(row)) {
          if (typeof v !== "string") continue;
          for (const line of v.split("\n")) {
            if (/^(not )?ok \d+/.test(line)) {
              total++;
              if (line.startsWith("not ok")) { failed++; console.log(line); }
            } else if (/^#|^1\.\.\d+/.test(line.trim())) console.log(line);
          }
        }
      }
    }
  } catch (e) {
    failed++;
    console.log(`ERROR: ${e.message}`);
    try { await client.query("rollback"); } catch {}
  }
  await client.end();
}
console.log(`\n${total - failed}/${total} passed${failed ? `, ${failed} FAILED` : ""}`);
process.exit(failed ? 1 : 0);
