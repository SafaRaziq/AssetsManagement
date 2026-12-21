"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUp } from "@/app/(auth)/actions";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { PasswordInput } from "@/components/forms/password-input";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      <div className="grid gap-2">
        <Label htmlFor="fullName">{t("Full name")}</Label>
        <Input id="fullName" name="fullName" autoComplete="name" required
          defaultValue={state?.values?.fullName} />
        <FieldError state={state} name="fullName" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="email">{t("Work e-mail")}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required
          defaultValue={state?.values?.email ?? email} />
        <FieldError state={state} name="email" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">{t("Password")}</Label>
        <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={8} />
        <FieldError state={state} name="password" />
      </div>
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
