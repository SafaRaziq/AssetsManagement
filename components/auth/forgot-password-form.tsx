"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowLeft } from "lucide-react";
import { requestPasswordReset } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/forms/form-message";
import { LiveField, checkEmail, checkLiveForm } from "@/components/forms/live-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useT } from "@/components/i18n/language-provider";

/**
 * "Forgot password?" form: one e-mail box. The Server Action asks the
 * Administrators to set a new password; after sending, the form is replaced by
 * the "request sent" message and a link back to the log-in page.
 */
export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(requestPasswordReset, undefined);
  const t = useT();

  if (state?.success) {
    return (
      <div className="grid gap-4">
        <FormMessage state={state} />
          <BackToLogin label={t("Back to log in")} />
      </div>
    );
  }

  return (
    <form action={formAction} onSubmit={checkLiveForm} noValidate className="grid gap-4">
      <FormMessage state={state} />
      <LiveField key={`email-${state?.values?.email ?? ""}`} id="email" name="email" label="E-mail" type="email"
        autoComplete="email" required check={checkEmail}
        defaultValue={state?.values?.email} serverError={state?.fieldErrors?.email?.[0]} />
      <SubmitButton className="w-full" pendingText={t("Sending…")}>{t("Ask for a new password")}</SubmitButton>
      <BackToLogin label={t("Back to log in")} />
    </form>
  );
}

function BackToLogin({ label }: { label: string }) {
  return (
    <Link href="/login" className="inline-flex items-center justify-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
      <ArrowLeft className="size-4" /> {label}
    </Link>
  );
}
