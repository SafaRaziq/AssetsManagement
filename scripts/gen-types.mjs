/**
 * Regenerates lib/supabase/database.types.ts from the cloud database.
 *
 *   npm run db:types:linked
 *
 * Uses SUPABASE_DB_URL from .env.local (no Supabase login token needed).
 * Run it after every new migration so TypeScript knows the new tables/columns.
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error("SUPABASE_DB_URL is missing in .env.local (see .env.example).");
  process.exit(1);
}

// Run the Supabase CLI (a Node script in node_modules) with this same Node,
// without a shell, so the password in the URL is never interpreted by a shell.
const output = execFileSync(
  process.execPath,
  ["node_modules/supabase/dist/supabase.js", "gen", "types", "typescript",
    "--schema", "graphql_public", "--schema", "public", `--remote=${url}`],
  { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
);
const types = output.trimStart();
if (!types.startsWith("export type Json")) {
  console.error("Unexpected output, file not changed:\n" + types.slice(0, 500));
  process.exit(1);
}
writeFileSync("lib/supabase/database.types.ts", types);
console.log("lib/supabase/database.types.ts updated.");
