"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/forms/form-message";
import { LiveField, checkEmail, checkLiveForm } from "@/components/forms/live-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useT } from "@/components/i18n/language-provider";

/**
 * companySetUp: before the company exists, "Sign up" creates the Administrator account;
 * afterwards it creates an account that joins the company straight away as Staff
 * (or, from an invitation link, one that joins with the invited role).
 */
export function LoginForm({ next, email, companySetUp }: { next?: string; email?: string; companySetUp: boolean }) {
  // useActionState keeps the value returned by the Server Action (errors etc.)
  const [state, formAction] = useActionState(login, undefined);
  const t = useT();

  return (
    // noValidate + checkLiveForm: our own messages next to the fields instead of the browser's pop-up.
    <form action={formAction} onSubmit={checkLiveForm} noValidate className="grid gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      {/* key: after a failed log-in the boxes start again from the value the server sent back. */}
      <LiveField key={`email-${state?.values?.email ?? ""}`} id="email" name="email" label="E-mail" type="email"
        autoComplete="email" required check={checkEmail}
        defaultValue={state?.values?.email ?? email} serverError={state?.fieldErrors?.email?.[0]} />
      {/* Log-in only checks that a password was typed: the strength rules are for NEW passwords. */}
      <LiveField key={`pw-${state?.error ?? ""}`} id="password" name="password" label="Password" password okText=""
        autoComplete="current-password" required check={(v) => (v === "" ? "Enter your password" : null)}
        serverError={state?.fieldErrors?.password?.[0]} />
      {/* Forgot password: asks an Administrator to set a new one (app/(auth)/forgot-password). */}
      <Link href="/forgot-password" className="-mt-2 justify-self-end text-sm font-medium text-primary underline-offset-4 hover:underline">
        {t("Forgot password?")}
      </Link>
      <SubmitButton className="w-full" pendingText={t("Logging in…")}>{t("Log in")}</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        {t("No account yet?")}{" "}
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}
          className="font-medium text-primary underline-offset-4 hover:underline">
          {t("Sign up")}
        </Link>
        {companySetUp && !next?.startsWith("/invite/") && (
          <span className="mt-1 block text-xs">{t("New accounts start as Staff.")}</span>
        )}
      </p>
    </form>
  );
}
