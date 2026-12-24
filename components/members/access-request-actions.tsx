"use client";

import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { decideAccessRequest } from "@/app/(app)/settings/members/actions";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/permissions";
import type { OrgRole } from "@/lib/types";
import { useT } from "@/components/i18n/language-provider";

/**
 * One row's controls in "Access requests": choose the role, then Approve or Reject.
 * Staff is pre-selected: the smallest access that is still useful.
 */
export function AccessRequestActions({ requestId, name, roles }: {
  requestId: string;
  name: string;
  roles: OrgRole[];
}) {
  const t = useT();
  const [role, setRole] = useState<OrgRole>("staff");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function decide(approve: boolean) {
    if (!approve && !confirm(`Reject the access request of ${name}? They cannot sign up again with this e-mail.`)) return;
    startTransition(async () => {
      const result = await decideAccessRequest(requestId, approve, role);
      setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        <select aria-label={`Role for ${name}`} value={role} onChange={(e) => setRole(e.target.value as OrgRole)}
          disabled={pending} className="h-8 rounded-md border border-input bg-transparent px-2 text-sm">
          {roles.map((r) => <option key={r} value={r}>{t(ROLE_LABELS[r])}</option>)}
        </select>
        <Button size="sm" disabled={pending} onClick={() => decide(true)}><Check /> {t("Approve")}</Button>
        <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => decide(false)}>
          <X /> {t("Reject")}</Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
