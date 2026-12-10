/**
 * Helpers for the location tree (Building → Floor → Room).
 * The database stores a flat list where each row knows its parent_id;
 * these functions turn it into a list in tree order, with depth and full path.
 */

export type LocationRow = {
  id: string;
  parent_id: string | null;
  name: string;
  address: string | null;
  is_active: boolean;
};

export type LocationNode = LocationRow & {
  depth: number; // 0 = top level
  path: string; // "Head Office › Floor 2 › Server Room" (without "Head Office" if it is the only site)
  childCount: number;
};

/** Returns the locations in tree order: each parent followed by its children (A–Z). */
export function buildLocationTree(rows: LocationRow[]): LocationNode[] {
  const byParent = new Map<string | null, LocationRow[]>();
  for (const row of rows) {
    const list = byParent.get(row.parent_id) ?? [];
    list.push(row);
    byParent.set(row.parent_id, list);
  }

  // A company with ONE site (e.g. only "HQ Shah Alam") doesn't need the site name in
  // every path: its rooms are just "Open office", "Server Room"… (shorter and less crowded).
  const onlyOneSite = (byParent.get(null)?.length ?? 0) === 1;

  const result: LocationNode[] = [];
  function visit(parentId: string | null, depth: number, parentPath: string) {
    const children = (byParent.get(parentId) ?? []).sort((a, b) => a.name.localeCompare(b.name));
    for (const child of children) {
      const path = parentPath ? `${parentPath} › ${child.name}` : child.name;
      result.push({ ...child, depth, path, childCount: byParent.get(child.id)?.length ?? 0 });
      visit(child.id, depth + 1, depth === 0 && onlyOneSite ? "" : path);
    }
  }
  visit(null, 0, "");
  return result;
}

/** Ids of a location and everything below it (it can't be moved into any of these). */
export function selfAndDescendantIds(rows: LocationRow[], id: string): Set<string> {
  const ids = new Set([id]);
  let added = true;
  while (added) {
    added = false;
    for (const row of rows) {
      if (row.parent_id && ids.has(row.parent_id) && !ids.has(row.id)) {
        ids.add(row.id);
        added = true;
      }
    }
  }
  return ids;
}
