import type { OrgRole } from "@/lib/types";

/**
 * Role-based permissions used by the UI to show/hide buttons and pages.
 *
 * IMPORTANT: this is only for user experience. The real security is enforced
 * by Row Level Security in the database — even if someone bypasses the UI,
 * the database refuses the action. Keep this table in sync with
 * docs/DATABASE_DESIGN.md §5.
 */
export const ROLES: OrgRole[] = ["admin", "asset_manager", "staff", "viewer", "auditor"];

/**
 * The 5 roles people can have. ("owner" is an old database value from before
 * 2026-12-17: it was merged into Administrator and can no longer be stored.
 * It stays in the lists below only because the database type still has it.)
 *
 * Names shown in the app. The database values stay short and technical
 * (e.g. asset_manager); only these labels are what users see.
 */
export const ROLE_LABELS: Record<OrgRole, string> = {
  owner: "Administrator", // old value, see above
  admin: "Administrator",
  asset_manager: "ICT Officer",
  staff: "Staff",
  viewer: "Management / Viewer",
  auditor: "Auditor",
};

export const ROLE_DESCRIPTIONS: Record<OrgRole, string> = {
  owner: "Same as Administrator.",
  admin: "Full control of the system: company settings, user accounts and roles (including other Administrators), sign-up and disposal approvals, staff records, assets and all reports.",
  asset_manager: "Daily ICT asset management: register and update assets, assign and relocate them, record repairs.",
  staff: "View your own staff information and the equipment assigned to you.",
  viewer: "Monitor and review: dashboard, asset inventory and reports. Cannot add, edit or delete anything.",
  auditor: "Review asset records, assignment history and procurement details for audits. Cannot change anything.",
};

const PERMISSIONS = {
  manageOrganization: ["owner", "admin"],
  /** Open Company settings (ICT Officers see it read-only; other roles not at all). */
  viewCompanySettings: ["owner", "admin", "asset_manager"],
  /** Write messages that arrive as notifications. */
  sendMessages: ["owner", "admin"],
  manageMembers: ["owner", "admin"],
  manageMasterData: ["owner", "admin", "asset_manager"],
  manageAssets: ["owner", "admin", "asset_manager"],
  /** See the whole asset register (read-only for viewer and auditor). */
  viewAllAssets: ["owner", "admin", "asset_manager", "viewer", "auditor"],
  /** See relocation history. Staff are included, but RLS only shows them moves to themselves. */
  viewAssetHistory: ["owner", "admin", "asset_manager", "auditor", "staff"],
  deleteAssets: ["owner", "admin"],
  approveDisposals: ["owner", "admin"],
  /** Approve / reject asset requests and tick "Open for asset requests". (Everyone may ASK for an asset.) */
  reviewAssetRequests: ["owner", "admin", "asset_manager"],
  viewAuditLog: ["owner", "admin", "auditor"],
} satisfies Record<string, OrgRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: OrgRole, permission: Permission): boolean {
  return (PERMISSIONS[permission] as OrgRole[]).includes(role);
}

/** Roles that `actorRole` is allowed to give to other people. */
export function assignableRoles(actorRole: OrgRole): OrgRole[] {
  return can(actorRole, "manageMembers") ? ROLES : [];
}
