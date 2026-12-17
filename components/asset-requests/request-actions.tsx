"use client";

import { useState, useTransition } from "react";
import { Ban, Check, X } from "lucide-react";
import { cancelAssetRequest, reviewAssetRequest } from "@/app/(app)/asset-requests/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ASSET_REQUEST_STATUS_COLORS, ASSET_REQUEST_STATUS_LABELS, type AssetRequestStatus } from "@/lib/asset-requests";
import { cn } from "@/lib/utils";

/** Coloured badge for a request's status. */
export function AssetRequestStatusBadge({ status }: { status: AssetRequestStatus }) {
  return (
    <Badge variant="outline" className={cn("border-transparent", ASSET_REQUEST_STATUS_COLORS[status])}>
      {ASSET_REQUEST_STATUS_LABELS[status]}
    </Badge>
  );
}

/**
 * Approve / Reject buttons for one waiting request (Administrator / ICT Officer).
 * Rejecting asks for a reason, which the requester sees in their notification.
 */
export function ReviewButtons({ requestId, who, asset }: { requestId: string; who: string; asset: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function decide(approve: boolean) {
    let notes: string | undefined;
    if (approve) {
      if (!confirm(`Give ${asset} to ${who}? It is assigned to them at once.`)) return;
    } else {
      // prompt() returns null when the user presses Cancel: then nothing happens.
      const answer = prompt(`Reject the request of ${who}? Give a short reason (required):`, "");
      if (answer === null) return;
      if (!answer.trim()) { setError("A reason is required to reject."); return; }
      notes = answer;
    }
    startTransition(async () => {
      const result = await reviewAssetRequest(requestId, approve, notes);
      setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" disabled={pending} onClick={() => decide(true)}><Check /> Approve</Button>
        <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => decide(false)}>
          <X /> Reject
        </Button>
      </div>
      {error && <p className="max-w-60 text-right text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Cancel a waiting request (the requester, or an Administrator / ICT Officer). Asks first. */
export function CancelRequestButton({ requestId }: { requestId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" disabled={pending} onClick={() => {
        if (!confirm("Cancel this request?")) return;
        startTransition(async () => setError((await cancelAssetRequest(requestId)).error));
      }}>
        <Ban /> Cancel
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
