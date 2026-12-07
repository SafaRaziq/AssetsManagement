"use client";

import { useActionState } from "react";
import { changePassword, updateProfile } from "@/app/(app)/settings/profile/actions";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { PasswordInput } from "@/components/forms/password-input";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Form to change your own display name. */
export function ProfileForm({ fullName, email }: { fullName: string; email: string }) {
  const [state, formAction] = useActionState(updateProfile, undefined);

  return (
    <form action={formAction} className="grid max-w-md gap-4">
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="fullName">Name</Label>
        <Input id="fullName" name="fullName" autoComplete="name" required
          defaultValue={state?.values?.fullName ?? fullName} />
        <FieldError state={state} name="fullName" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="email">E-mail (used to log in)</Label>
        <Input id="email" value={email} disabled readOnly />
      </div>
      <SubmitButton className="w-fit" pendingText="Saving…">Save name</SubmitButton>
    </form>
  );
}

/** Form to change your own password (asks for the current one first). */
export function ChangePasswordForm() {
  const [state, formAction] = useActionState(changePassword, undefined);

  return (
    // key: after a success the form is re-created, which empties the fields.
    <form key={state?.success} action={formAction} className="grid max-w-md gap-4">
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="currentPassword">Current password</Label>
        <PasswordInput id="currentPassword" name="currentPassword" autoComplete="current-password" required />
        <FieldError state={state} name="currentPassword" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="newPassword">New password</Label>
        <PasswordInput id="newPassword" name="newPassword" autoComplete="new-password" required minLength={8} />
        <FieldError state={state} name="newPassword" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="confirmPassword">Confirm new password</Label>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" required minLength={8} />
        <FieldError state={state} name="confirmPassword" />
      </div>
      <SubmitButton className="w-fit" pendingText="Changing…">Change password</SubmitButton>
    </form>
  );
}
