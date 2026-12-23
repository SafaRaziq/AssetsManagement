"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUp } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/forms/form-message";
import { LiveField, checkEmail, checkFullName, checkLiveForm } from "@/components/forms/live-field";
import { NewPasswordField } from "@/components/forms/new-password-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useT } from "@/components/i18n/language-provider";

/** submitLabel: the text on the button (default "Create account"). */
export function SignUpForm({ next, email, submitLabel = "Create account" }: {
  next?: string;
  email?: string;
  submitLabel?: string;
}) {
  const [state, formAction] = useActionState(signUp, undefined);
  const t = useT();

  if (state?.success) return <FormMessage state={state} />;

  return (
    // noValidate + checkLiveForm: our own messages next to the fields instead of the browser's pop-up.
    <form action={formAction} onSubmit={checkLiveForm} noValidate className="grid gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      {/* key: after a server error the boxes start again from the values it sent back. */}
      <LiveField key={`name-${state?.values?.fullName ?? ""}`} id="fullName" name="fullName" label="Full name"
        autoComplete="name" required check={checkFullName}
        defaultValue={state?.values?.fullName} serverError={state?.fieldErrors?.fullName?.[0]} />
      <LiveField key={`email-${state?.values?.email ?? ""}`} id="email" name="email" label="Work e-mail" type="email"
        autoComplete="email" required check={checkEmail}
        defaultValue={state?.values?.email ?? email} serverError={state?.fieldErrors?.email?.[0]} />
      <NewPasswordField key={`pw-${state?.error ?? ""}`} id="password" name="password" label="Create a password"
        serverError={state?.fieldErrors?.password?.[0]} />
      <SubmitButton className="w-full" pendingText={t("Creating account…")}>{t(submitLabel)}</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
