"use client";

import { useState, useTransition } from "react";
import { Check, Copy } from "lucide-react";
import { revokeInvitation } from "@/app/(app)/settings/members/actions";
import { Button } from "@/components/ui/button";

export function InvitationActions({ invitationId, link }: { invitationId: string; link: string }) {
  const [pending, startTransition] = useTransition();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string>();

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={async () => {
          await navigator.clipboard.writeText(link);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}>
          {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy link"}
        </Button>
        <Button size="sm" variant="ghost" className="text-destructive" disabled={pending}
          onClick={() => startTransition(async () => {
            const result = await revokeInvitation(invitationId);
            if (result.error) setError(result.error);
          })}>
          Revoke
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
