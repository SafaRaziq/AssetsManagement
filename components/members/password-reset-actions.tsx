"use client";

import { useActionState, useState, useTransition } from "react";
import { KeyRound, X } from "lucide-react";
import { dismissPasswordReset, resetForgottenPassword } from "@/app/(app)/settings/members/actions";
import { ButtonDialog } from "@/components/app/button-dialog";
import { FormMessage } from "@/components/forms/form-message";
import { checkLiveForm } from "@/components/forms/live-field";
import { NewPasswordField } from "@/components/forms/new-password-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/i18n/language-provider";

/**
 * Buttons for one row of "Password reset requests":
 *   Set new password = a pop-up with the new password (strength bar + rules);
 *   Dismiss          = close the request without a new password.
 */
export function PasswordResetActions({ userId, name }: { userId: string; name: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function dismiss() {
    if (!confirm(`Dismiss the request of ${name}? Their password stays the same.`)) return;
    startTransition(async () => setError((await dismissPasswordReset(userId)).error));
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        <ButtonDialog
          trigger={<Button size="sm"><KeyRound /> {t("Set new password")}</Button>}
          title={`New password for ${name}`}
          description="Choose a password, then tell it to them (in person or by phone). They can change it later in My profile."
        >
          <ResetForm userId={userId} />
        </ButtonDialog>
        <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={dismiss}>
          <X /> {t("Dismiss")}</Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function ResetForm({ userId }: { userId: string }) {
  const [state, formAction] = useActionState(resetForgottenPassword, undefined);
  return (
    <form action={formAction} onSubmit={checkLiveForm} noValidate className="grid gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="userId" value={userId} />
      <NewPasswordField id={`reset-${userId}`} name="newPassword" label="New password"
        serverError={state?.fieldErrors?.newPassword?.[0]} />
      <SubmitButton className="w-fit" pendingText="Saving…">Set password</SubmitButton>
    </form>
  );
}
