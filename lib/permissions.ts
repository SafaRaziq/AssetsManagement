import type { OrgRole } from "@/lib/types";

/**
 * Role-based permissions used by the UI to show/hide buttons and pages.
 *
 * IMPORTANT: this is only for user experience. The real security is enforced
 * by Row Level Security in the database — even if someone bypasses the UI,
 * the database refuses the action. Keep this table in sync with
 * docs/DATABASE_DESIGN.md §5.
 */
export const ROLES: OrgRole[] = ["owner", "admin", "asset_manager", "staff"];

export const ROLE_LABELS: Record<OrgRole, string> = {
  owner: "Owner",
  admin: "Admin",
  asset_manager: "Asset Manager",
  staff: "Staff",
};

export const ROLE_DESCRIPTIONS: Record<OrgRole, string> = {
  owner: "Full control, including deleting the organization.",
  admin: "Manage settings, members and all assets.",
  asset_manager: "Manage master data, assets, assignments and maintenance.",
  staff: "View assets assigned to them and submit requests.",
};

const PERMISSIONS = {
  manageOrganization: ["owner", "admin"],
  manageMembers: ["owner", "admin"],
  manageMasterData: ["owner", "admin", "asset_manager"],
  manageAssets: ["owner", "admin", "asset_manager"],
  deleteAssets: ["owner", "admin"],
  approveDisposals: ["owner", "admin"],
  viewAuditLog: ["owner", "admin"],
} satisfies Record<string, OrgRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: OrgRole, permission: Permission): boolean {
  return (PERMISSIONS[permission] as OrgRole[]).includes(role);
}

/** Roles that `actorRole` is allowed to give to other people. */
export function assignableRoles(actorRole: OrgRole): OrgRole[] {
  if (actorRole === "owner") return ROLES;
  if (actorRole === "admin") return ["admin", "asset_manager", "staff"];
  return [];
}
