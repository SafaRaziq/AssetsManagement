"use client";

import { useState, useTransition } from "react";
import { Ban, PackageCheck, X } from "lucide-react";
import { cancelAssetReturn, reviewAssetReturn } from "@/app/(app)/asset-requests/actions";
import { useT } from "@/components/i18n/language-provider";
import { Tr } from "@/components/i18n/tr";
import { selectClass } from "@/components/master-data/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RETURN_STATUS_COLORS, RETURN_STATUS_LABELS, type AssetReturnStatus } from "@/lib/asset-returns";
import { cn } from "@/lib/utils";

/** Coloured badge for a return's status. */
export function ReturnStatusBadge({ status }: { status: AssetReturnStatus }) {
  return (
    <Badge variant="outline" className={cn("border-transparent", RETURN_STATUS_COLORS[status])}>
      <Tr>{RETURN_STATUS_LABELS[status]}</Tr>
    </Badge>
  );
}

/**
 * "Received" + "Reject" for one waiting return (Administrator / ICT Officer).
 * Received opens a small pop-up: in which room is the asset kept now?
 * (normally the IT Store, chosen first). Reject asks for a reason.
 */
export function ReviewReturnButtons({ returnId, who, asset, rooms, defaultRoom }: {
  returnId: string; who: string; asset: string;
  rooms: { id: string; name: string }[]; defaultRoom?: string;
}) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [room, setRoom] = useState(defaultRoom ?? rooms[0]?.id ?? "");
  const [notes, setNotes] = useState("");

  function run(receive: boolean, reason?: string) {
    startTransition(async () => {
      const result = await reviewAssetReturn(returnId, receive, receive ? room : undefined, reason);
      setError(result.error);
    });
  }
  function reject() {
    const answer = prompt(t("Reject the return of {who}? Give a short reason (required):", { who }), "");
    if (answer === null) return;
    if (!answer.trim()) { setError(t("A reason is required to reject.")); return; }
    run(false, answer);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        <Dialog>
          <DialogTrigger asChild>
            <Button size="sm" disabled={pending}><PackageCheck /> {t("Received")}</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>{t("Asset received")}</DialogTitle>
              <DialogDescription>{t("{asset} is back from {who}.", { asset, who })}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor={`room-${returnId}`}>{t("Where is it kept now?")}</Label>
              <select id={`room-${returnId}`} value={room} onChange={(e) => setRoom(e.target.value)} className={selectClass}>
                {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <Label htmlFor={`notes-${returnId}`}>{t("Note (optional)")}</Label>
              <input id={`notes-${returnId}`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500}
                className={selectClass} placeholder={t("e.g. Charger missing")} />
            </div>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline">{t("Cancel")}</Button></DialogClose>
              <DialogClose asChild>
                <Button disabled={!room} onClick={() => run(true, notes)}><PackageCheck /> {t("Confirm")}</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={reject}>
          <X /> {t("Reject")}
        </Button>
      </div>
      {error && <p className="max-w-60 text-right text-xs text-destructive">{t(error)}</p>}
    </div>
  );
}

/** Cancel a waiting return (the person, or an Administrator / ICT Officer). Asks first. */
export function CancelReturnButton({ returnId }: { returnId: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" disabled={pending} onClick={() => {
        if (!confirm(t("Cancel this return?"))) return;
        startTransition(async () => setError((await cancelAssetReturn(returnId)).error));
      }}>
        <Ban /> {t("Cancel")}
      </Button>
      {error && <p className="text-xs text-destructive">{t(error)}</p>}
    </div>
  );
}
