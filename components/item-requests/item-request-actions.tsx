"use client";

import { useActionState, useState, useTransition } from "react";
import { Ban, Check, X } from "lucide-react";
import { cancelItemRequest, completeItemRequest, reviewItemRequest } from "@/app/(app)/item-requests/actions";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FULFIL_METHODS, OLD_ITEM_ACTIONS, type ItemRequestKind } from "@/lib/item-requests";

/**
 * Approve / Reject a waiting request (Administrator / ICT Officer).
 * Rejecting asks for a reason, which the applicant sees in their notification.
 */
export function ReviewItemButtons({ requestId }: { requestId: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function decide(approve: boolean) {
    let notes: string | undefined;
    if (approve) {
      if (!confirm(t("Approve this request? The applicant is told that the ICT team will prepare it."))) return;
    } else {
      // prompt() returns null when the user presses Cancel: then nothing happens.
      const answer = prompt(t("Reject this request? Give a short reason (required):"), "");
      if (answer === null) return;
      if (!answer.trim()) { setError(t("A reason is required to reject.")); return; }
      notes = answer;
    }
    startTransition(async () => setError((await reviewItemRequest(requestId, approve, notes)).error));
  }

  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => decide(true)}><Check /> {t("Approve")}</Button>
        <Button variant="ghost" className="text-destructive" disabled={pending} onClick={() => decide(false)}>
          <X /> {t("Reject")}
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{t(error)}</p>}
    </div>
  );
}

/** Cancel the request (asks first). */
export function CancelItemButton({ requestId }: { requestId: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="grid gap-1">
      <Button variant="outline" disabled={pending} onClick={() => {
        if (!confirm(t("Cancel this request?"))) return;
        startTransition(async () => setError((await cancelItemRequest(requestId)).error));
      }}>
        <Ban /> {t("Cancel request")}
      </Button>
      {error && <p className="text-sm text-destructive">{t(error)}</p>}
    </div>
  );
}

/** Section F (for IT): filled when the replacement / upgrade is done. */
export function CompleteItemForm({ requestId, kind, today }: { requestId: string; kind: ItemRequestKind; today: string }) {
  const t = useT();
  const [state, formAction] = useActionState(completeItemRequest, undefined);
  const v = state?.values ?? {};
  const radio = (name: string, options: { value: string; label: string }[]) => (
    <div className="flex flex-wrap gap-x-6 gap-y-2">
      {options.map((o) => (
        <label key={o.value} className="flex items-center gap-2 text-sm">
          <input type="radio" name={name} value={o.value} required defaultChecked={v[name] === o.value}
            className="size-4 accent-primary" />
          {t(o.label)}
        </label>
      ))}
    </div>
  );

  return (
    <form action={formAction} className="grid gap-4">
      <input type="hidden" name="requestId" value={requestId} />
      {kind === "upgrade" && (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">{t("Compatibility checked")}</legend>
          {radio("compatibility", [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }])}
        </fieldset>
      )}
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">{t(kind === "replacement" ? "Replacement method" : "Part source")}</legend>
        {radio("method", FULFIL_METHODS[kind])}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="f-newSerial">{t(kind === "replacement" ? "New item serial no." : "New part serial no.")}</Label>
          <Input id="f-newSerial" name="newSerial" maxLength={100} defaultValue={v.newSerial} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="f-completedOn">{t(kind === "replacement" ? "Date issued" : "Date completed")}</Label>
          <Input id="f-completedOn" name="completedOn" type="date" required max={today} defaultValue={v.completedOn ?? today} />
        </div>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">{t(kind === "replacement" ? "Old item" : "Old part")}</legend>
        {radio("oldItem", OLD_ITEM_ACTIONS[kind])}
      </fieldset>
      <div className="grid gap-2">
        <Label htmlFor="f-remarks">{t("Remarks")}</Label>
        <textarea id="f-remarks" name="remarks" rows={2} maxLength={500} defaultValue={v.remarks}
          className="min-h-16 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs dark:bg-input/30" />
      </div>
      <FormMessage state={state} />
      <div className="flex justify-end">
        <SubmitButton pendingText="Saving…">{t("Mark as completed")}</SubmitButton>
      </div>
    </form>
  );
}
