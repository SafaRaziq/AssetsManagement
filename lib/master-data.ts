import "server-only";
import { notFound } from "next/navigation";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";

/**
 * Used at the top of every master-data page: the user must be Administrator or
 * Asset Manager. Others get a "404 not found" page. (The database would also
 * refuse their changes through RLS; this just keeps the UI tidy.)
 */
export async function requireMasterDataAccess() {
  const current = await requireOrg();
  if (!can(current.role, "manageMasterData")) notFound();
  return current;
}

/** Small "Active / Inactive" label text used in the tables. */
export function activeLabel(isActive: boolean) {
  return isActive ? "Active" : "Inactive";
}
