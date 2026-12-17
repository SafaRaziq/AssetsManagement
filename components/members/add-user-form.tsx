"use client";

import { useActionState } from "react";
import { addUser } from "@/app/(app)/settings/members/actions";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { PasswordInput } from "@/components/forms/password-input";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_LABELS } from "@/lib/permissions";
import type { OrgRole } from "@/lib/types";

/** Administrator form: create a colleague's login account directly, with a first password. */
export function AddUserForm({ roles }: { roles: OrgRole[] }) {
  const [state, formAction] = useActionState(addUser, undefined);

  return (
    // key: after a success the form is re-created, which empties the fields.
    <form key={state?.success} action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="add-fullName">Full name</Label>
          <Input id="add-fullName" name="fullName" required defaultValue={state?.values?.fullName} />
          <FieldError state={state} name="fullName" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="add-email">E-mail (used to log in)</Label>
          <Input id="add-email" name="email" type="email" required placeholder="colleague@company.com"
            defaultValue={state?.values?.email} />
          <FieldError state={state} name="email" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="add-role">Role</Label>
          {/* key: see components/master-data/fields.tsx (keeps the chosen option after an error) */}
          <select key={state?.values?.role ?? "staff"} id="add-role" name="role" defaultValue={state?.values?.role ?? "staff"}
            className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30">
            {roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="add-jobTitle">Job title (optional)</Label>
          <Input id="add-jobTitle" name="jobTitle" defaultValue={state?.values?.jobTitle} />
          <FieldError state={state} name="jobTitle" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="add-password">First password</Label>
          <PasswordInput id="add-password" name="password" autoComplete="new-password" required minLength={8} />
          <FieldError state={state} name="password" />
        </div>
      </div>
      <SubmitButton className="w-fit" pendingText="Adding…">Add user</SubmitButton>
    </form>
  );
}
