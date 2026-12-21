"use client";

import { useState, useTransition } from "react";
import { Ban, Check, X } from "lucide-react";
import { cancelAssetRequest, reviewAssetRequest } from "@/app/(app)/asset-requests/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ASSET_REQUEST_STATUS_COLORS, ASSET_REQUEST_STATUS_LABELS, type AssetRequestStatus } from "@/lib/asset-requests";
import { cn } from "@/lib/utils";
import { Tr } from "@/components/i18n/tr";
import { useT } from "@/components/i18n/language-provider";

/** Coloured badge for a request's status. */
export function AssetRequestStatusBadge({ status }: { status: AssetRequestStatus }) {
  return (
    <Badge variant="outline" className={cn("border-transparent", ASSET_REQUEST_STATUS_COLORS[status])}>
      <Tr>{ASSET_REQUEST_STATUS_LABELS[status]}</Tr>
    </Badge>
  );
}

/**
 * Approve / Reject buttons for one waiting request (Administrator / ICT Officer).
 * Rejecting asks for a reason, which the requester sees in their notification.
 */
export function ReviewButtons({ requestId, who, asset }: { requestId: string; who: string; asset: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function decide(approve: boolean) {
    let notes: string | undefined;
    if (approve) {
      if (!confirm(t("Give {asset} to {who}? It is assigned to them at once.", { asset, who }))) return;
    } else {
      // prompt() returns null when the user presses Cancel: then nothing happens.
      const answer = prompt(t("Reject the request of {who}? Give a short reason (required):", { who }), "");
      if (answer === null) return;
      if (!answer.trim()) { setError(t("A reason is required to reject.")); return; }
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
        <Button size="sm" disabled={pending} onClick={() => decide(true)}><Check /> {t("Approve")}</Button>
        <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => decide(false)}>
          <X /> {t("Reject")}
        </Button>
      </div>
      {error && <p className="max-w-60 text-right text-xs text-destructive">{t(error)}</p>}
    </div>
  );
}

/** Cancel a waiting request (the requester, or an Administrator / ICT Officer). Asks first. */
export function CancelRequestButton({ requestId }: { requestId: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" disabled={pending} onClick={() => {
        if (!confirm(t("Cancel this request?"))) return;
        startTransition(async () => setError((await cancelAssetRequest(requestId)).error));
      }}>
        <Ban /> {t("Cancel")}
      </Button>
      {error && <p className="text-xs text-destructive">{t(error)}</p>}
    </div>
  );
}
