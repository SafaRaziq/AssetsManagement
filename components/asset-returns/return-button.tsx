"use client";

import { useActionState, useState } from "react";
import { CircleCheck, Clock, Undo2 } from "lucide-react";
import { requestAssetReturn } from "@/app/(app)/asset-requests/actions";
import { useT } from "@/components/i18n/language-provider";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { SelectField, TextAreaField } from "@/components/master-data/fields";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { RETURN_REASON_LABELS, RETURN_REASONS } from "@/lib/asset-returns";

/**
 * "Return this asset" button + pop-up, for the person who holds the asset.
 * Used on the Asset requests page (My assets) and on the asset's own page.
 * The pop-up asks why (needs repair, upgrade, ...) and calls
 * request_asset_return() in the database, which checks that the caller
 * really holds the asset.
 *
 * waiting = a return is already sent: the button turns into "Waiting for ICT".
 * It stays the SAME component on purpose: after "Send return" the page
 * refreshes, and the open pop-up must stay to show "Return sent".
 */
export function ReturnAssetButton({ asset, waiting = false, size = "sm", className }: {
  asset: { id: string; asset_tag: string; name: string };
  waiting?: boolean;
  size?: "sm" | "default";
  className?: string;
}) {
  const t = useT();
  // A new key = a fresh form each time the pop-up is opened again.
  const [round, setRound] = useState(0);
  return (
    <Dialog onOpenChange={(open) => { if (!open) setRound((r) => r + 1); }}>
      <DialogTrigger asChild>
        {waiting ? (
          <Button size={size} variant="outline" disabled className={className}><Clock /> {t("Waiting for ICT")}</Button>
        ) : (
          <Button size={size} variant="outline" className={className}><Undo2 /> {t("Return")}</Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <ReturnForm key={round} asset={asset} />
      </DialogContent>
    </Dialog>
  );
}

function ReturnForm({ asset }: { asset: { id: string; asset_tag: string; name: string } }) {
  const t = useT();
  const [state, formAction] = useActionState(requestAssetReturn, undefined);
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("Return {name}", { name: asset.name })}</DialogTitle>
        <DialogDescription>
          <span className="font-mono">{asset.asset_tag}</span> · {t("Send it back to the ICT team at HQ.")}
        </DialogDescription>
      </DialogHeader>
      {state?.success ? (
        <>
          <p className="flex items-start gap-2 text-sm">
            <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" /> {t(state.success)}
          </p>
          <DialogFooter>
            <DialogClose asChild><Button>{t("Done")}</Button></DialogClose>
          </DialogFooter>
        </>
      ) : (
        <form action={formAction} className="grid gap-4">
          <FormMessage state={state} />
          <input type="hidden" name="assetId" value={asset.id} />
          <SelectField name="reason" label="Why are you returning it?" state={state} defaultValue="repair"
            options={RETURN_REASONS.map((r) => ({ value: r, label: RETURN_REASON_LABELS[r] }))} />
          <TextAreaField name="details" label="Details (optional for most reasons)" state={state} defaultValue=""
            maxLength={500} rows={2} placeholder={t("e.g. The screen flickers / I need a faster laptop.")} />
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">{t("Cancel")}</Button></DialogClose>
            <SubmitButton pendingText="Sending…"><Undo2 /> {t("Send return")}</SubmitButton>
          </DialogFooter>
        </form>
      )}
    </>
  );
}
