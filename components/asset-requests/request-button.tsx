"use client";

import { useActionState, useState } from "react";
import { Ban, CircleCheck, FileSignature, HandHelping } from "lucide-react";
import { requestAsset } from "@/app/(app)/asset-requests/actions";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextAreaField } from "@/components/master-data/fields";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { useT } from "@/components/i18n/language-provider";

/**
 * "Request this asset" button + pop-up. Used on the Asset requests page and on
 * an asset's own page.
 *
 * - The asset can be requested (`blockedReason` is null): the pop-up has a short
 *   form ("Why do you need it?") that calls request_asset() in the database.
 * - It can't (not open for requests, in use, already asked for, ...): the
 *   pop-up says "Not available for request" and why. The database refuses such
 *   a request too, so this is only for a clear message.
 */
export function RequestAssetButton({
  asset, blockedReason, size = "sm", className, label = "Request", blockedLabel = "Not available", details,
}: {
  asset: { id: string; asset_tag: string; name: string };
  blockedReason: string | null;
  size?: "sm" | "default";
  className?: string;
  /** Text of the button when the asset can be requested. */
  label?: string;
  /** Text of the button when it can't (the pop-up still explains why). */
  blockedLabel?: string;
  /** Extra content at the top of the request pop-up (picture, specs). */
  details?: React.ReactNode;
}) {
  // A new key = a fresh form each time the pop-up is opened again.
  const t = useT();
  const [round, setRound] = useState(0);
  // What the pop-up shows is decided when it OPENS. After "Send request" the page
  // refreshes and the asset becomes "already asked for"; without this the open
  // pop-up would jump to "Not available" instead of showing "Request sent".
  const [shownReason, setShownReason] = useState<string | null>(blockedReason);
  return (
    <Dialog onOpenChange={(open) => {
      if (open) setShownReason(blockedReason);
      else setRound((r) => r + 1);
    }}>
      <DialogTrigger asChild>
        <Button size={size} variant={blockedReason ? "outline" : "default"} className={className}>
          {blockedReason ? <Ban /> : <HandHelping />} {t(blockedReason ? blockedLabel : label)}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        {shownReason ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><Ban className="size-5 text-destructive" /> {t("Not available for request")}</DialogTitle>
              <DialogDescription>
                <span className="font-mono">{asset.asset_tag}</span> · {asset.name}
              </DialogDescription>
            </DialogHeader>
            <p className="text-sm">{t(shownReason)}</p>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline">{t("Close")}</Button></DialogClose>
            </DialogFooter>
          </>
        ) : (
          <RequestForm key={round} asset={asset} details={details} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RequestForm({ asset, details }: { asset: { id: string; asset_tag: string; name: string }; details?: React.ReactNode }) {
  const t = useT();
  const [state, formAction] = useActionState(requestAsset, undefined);
  return (
    <>
      <DialogHeader>
        <DialogTitle>{asset.name}</DialogTitle>
        <DialogDescription className="font-mono">{asset.asset_tag}</DialogDescription>
      </DialogHeader>
      {details}
      {state?.success ? (
        <>
          <p className="flex items-start gap-2 text-sm">
            <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" /> {t(state.success)}
          </p>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">{t("Done")}</Button></DialogClose>
            {/* Opens the printable form in a new tab, so this page stays as it is. */}
            {state.createdId && (
              <Button asChild>
                <a href={`/print/undertaking/${state.createdId}`} target="_blank" rel="noopener">
                  <FileSignature /> {t("Print undertaking form")}
                </a>
              </Button>
            )}
          </DialogFooter>
        </>
      ) : (
        <form action={formAction} className="grid gap-4">
          <FormMessage state={state} />
          <input type="hidden" name="assetId" value={asset.id} />
          <TextAreaField name="reason" label="Why do you need it?" state={state} defaultValue="" required maxLength={500}
            rows={2} placeholder={t("e.g. My laptop broke / I am a new joiner.")} />
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">{t("Cancel")}</Button></DialogClose>
            <SubmitButton pendingText="Sending…"><HandHelping /> {t("Send request")}</SubmitButton>
          </DialogFooter>
        </form>
      )}
    </>
  );
}
