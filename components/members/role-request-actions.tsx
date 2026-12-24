"use client";

import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { decideRoleRequest } from "@/app/(app)/settings/members/actions";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/i18n/language-provider";

/**
 * Approve / Decline buttons for one row of "Role change requests".
 * Declining asks for an optional note, which the member sees in their notification.
 */
export function RoleRequestActions({ requestId, name, roleLabel }: {
  requestId: string;
  name: string;
  roleLabel: string;
}) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function decide(approve: boolean) {
    let note: string | undefined;
    if (approve) {
      if (!confirm(`Make ${name} ${roleLabel}?`)) return;
    } else {
      // prompt() returns null when the user presses Cancel: then nothing happens.
      const answer = prompt(`Decline the request of ${name}? You may add a short reason (optional):`, "");
      if (answer === null) return;
      note = answer;
    }
    startTransition(async () => {
      const result = await decideRoleRequest(requestId, approve, note);
      setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" disabled={pending} onClick={() => decide(true)}><Check /> {t("Approve")}</Button>
        <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => decide(false)}>
          <X /> {t("Decline")}</Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
