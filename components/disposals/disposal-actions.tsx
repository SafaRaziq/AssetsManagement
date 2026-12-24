"use client";

import { useActionState } from "react";
import { Ban, Check, X } from "lucide-react";
import { cancelDisposal, completeDisposal, reviewDisposal } from "@/app/(app)/disposals/actions";
import { FormMessage } from "@/components/forms/form-message";
import { useT } from "@/components/i18n/language-provider";
import { MoneyField } from "@/components/forms/money-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextAreaField, TextField } from "@/components/master-data/fields";
import { todayIso } from "@/lib/maintenance";

/**
 * The small forms on a disposal request's page. The page decides which one
 * the current user sees (and the database checks the permission again).
 */

/** Step 2: Administrator approves or rejects. Two submit buttons, one form. */
export function ReviewForm({ requestId }: { requestId: string }) {
  const t = useT();
  const [state, formAction] = useActionState(reviewDisposal, undefined);
  return (
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="requestId" value={requestId} />
      <TextAreaField name="notes" label="Notes (required to reject)" state={state} defaultValue="" maxLength={1000}
        placeholder="e.g. Approved, sell to the highest staff offer. / Rejected: still useful as a spare." />
      <div className="flex flex-wrap gap-2">
        {/* The button that was clicked sends decision=approve or decision=reject. */}
        <SubmitButton name="decision" value="approve" pendingText="Saving…"><Check /> {t("Approve")}</SubmitButton>
        <SubmitButton name="decision" value="reject" variant="outline" pendingText="Saving…"><X /> {t("Reject")}</SubmitButton>
      </div>
    </form>
  );
}

/** Step 3: the asset has really gone. */
export function CompleteForm({ requestId, currency, sold }: { requestId: string; currency: string; sold: boolean }) {
  const t = useT();
  const [state, formAction] = useActionState(completeDisposal, undefined);
  const today = todayIso();
  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><FormMessage state={state} /></div>
      <input type="hidden" name="requestId" value={requestId} />
      <TextField name="disposedOn" label="Disposed on" type="date" state={state} defaultValue={today} max={today} required />
      <MoneyField name="disposalValue" label={sold ? "Received" : "Received (optional)"} currency={currency} state={state}
        placeholder={sold ? "0.00" : "Usually nothing"} />
      <TextAreaField name="notes" label="Details (optional)" state={state} defaultValue="" maxLength={1000}
        className="sm:col-span-2" placeholder="Buyer or receiver, receipt / certificate number…" />
      <p className="text-xs text-muted-foreground sm:col-span-2">
        {t("The asset becomes Disposed. If someone still holds it, the return is recorded in its history, and open maintenance jobs are cancelled. This cannot be undone.")}
      </p>
      <SubmitButton className="w-fit" pendingText="Saving…">Mark as disposed</SubmitButton>
    </form>
  );
}

/** Cancel a pending or approved request (requester or Administrator). Asks first. */
export function CancelForm({ requestId }: { requestId: string }) {
  const t = useT();
  const [state, formAction] = useActionState(cancelDisposal, undefined);
  return (
    <form action={formAction} className="grid gap-2"
      onSubmit={(e) => { if (!window.confirm(t("Cancel this disposal request?"))) e.preventDefault(); }}>
      <FormMessage state={state} />
      <input type="hidden" name="requestId" value={requestId} />
      <SubmitButton variant="outline" className="w-fit" pendingText="Cancelling…"><Ban /> {t("Cancel request")}</SubmitButton>
    </form>
  );
}
