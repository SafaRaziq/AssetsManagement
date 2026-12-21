"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login } from "@/app/(auth)/actions";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { PasswordInput } from "@/components/forms/password-input";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      <div className="grid gap-2">
        <Label htmlFor="email">{t("E-mail")}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required
          defaultValue={state?.values?.email ?? email} />
        <FieldError state={state} name="email" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">{t("Password")}</Label>
        <PasswordInput id="password" name="password" autoComplete="current-password" required />
        <FieldError state={state} name="password" />
      </div>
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
