"use client";

import { useState, useTransition } from "react";
import { removeMember, updateMember } from "@/app/(app)/settings/members/actions";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/permissions";
import type { OrgRole } from "@/lib/types";

type Props = {
  memberId: string;
  role: OrgRole;
  status: "active" | "suspended";
  isSelf: boolean;
  canManage: boolean;
  roleOptions: OrgRole[];
};

/** Role dropdown + suspend/remove buttons for one row of the members table. */
export function MemberActions({ memberId, role, status, isSelf, canManage, roleOptions }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function run(fn: () => Promise<{ error?: string }>) {
    setError(undefined);
    startTransition(async () => {
      const result = await fn();
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {canManage ? (
          <select
            aria-label="Role"
            value={role}
            disabled={pending}
            onChange={(e) => run(() => updateMember({ memberId, role: e.target.value }))}
            className="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
          >
            {/* Always show the current role, even if you can't assign it */}
            {[...new Set([role, ...roleOptions])].map((r) => (
              <option key={r} value={r} disabled={!roleOptions.includes(r)}>{ROLE_LABELS[r]}</option>
            ))}
          </select>
        ) : (
          <span className="text-sm">{ROLE_LABELS[role]}</span>
        )}
        {canManage && !isSelf && (
          <Button size="sm" variant="outline" disabled={pending}
            onClick={() => run(() => updateMember({ memberId, status: status === "active" ? "suspended" : "active" }))}>
            {status === "active" ? "Suspend" : "Activate"}
          </Button>
        )}
        {(canManage || isSelf) && (
          <Button size="sm" variant="ghost" className="text-destructive" disabled={pending}
            onClick={() => {
              const msg = isSelf ? "Leave this organization?" : "Remove this member from the organization?";
              if (confirm(msg)) run(() => removeMember(memberId));
            }}>
            {isSelf ? "Leave" : "Remove"}
          </Button>
        )}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
