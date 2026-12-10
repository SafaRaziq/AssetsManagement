"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login } from "@/app/(auth)/actions";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { PasswordInput } from "@/components/forms/password-input";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * companySetUp: before the company exists, "Sign up" creates the Administrator account.
 * Afterwards there is no sign-up: an Administrator adds people (or sends an
 * invitation link, which brings them to /signup with next=/invite/...).
 */
export function LoginForm({ next, email, companySetUp }: { next?: string; email?: string; companySetUp: boolean }) {
  // useActionState keeps the value returned by the Server Action (errors etc.)
  const [state, formAction] = useActionState(login, undefined);

  return (
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      <div className="grid gap-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required
          defaultValue={state?.values?.email ?? email} />
        <FieldError state={state} name="email" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Password</Label>
        <PasswordInput id="password" name="password" autoComplete="current-password" required />
        <FieldError state={state} name="password" />
      </div>
      <SubmitButton className="w-full" pendingText="Logging in…">Log in</SubmitButton>
      {companySetUp && !next?.startsWith("/invite/") ? (
        <p className="text-center text-sm text-muted-foreground">No account yet? Ask your administrator to add you.</p>
      ) : (
        <p className="text-center text-sm text-muted-foreground">
          No account yet?{" "}
          <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}
            className="font-medium text-primary underline-offset-4 hover:underline">
            {companySetUp ? "Create your account" : "Sign up"}
          </Link>
        </p>
      )}
    </form>
  );
}
