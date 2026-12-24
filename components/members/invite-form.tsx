"use client";

import { useActionState } from "react";
import { inviteMember } from "@/app/(app)/settings/members/actions";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_LABELS } from "@/lib/permissions";
import type { OrgRole } from "@/lib/types";
import { useT } from "@/components/i18n/language-provider";

export function InviteForm({ roles }: { roles: OrgRole[] }) {
  const t = useT();
  const [state, formAction] = useActionState(inviteMember, undefined);

  return (
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-[1fr_200px_auto] sm:items-end">
        <div className="grid gap-2">
          <Label htmlFor="invite-email">{t("E-mail")}</Label>
          <Input id="invite-email" name="email" type="email" required placeholder="colleague@company.com"
            defaultValue={state?.values?.email} />
          <FieldError state={state} name="email" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="invite-role">{t("Role")}</Label>
          {/* key: see components/master-data/fields.tsx (keeps the chosen option after an error) */}
          <select key={state?.values?.role ?? "staff"} id="invite-role" name="role" defaultValue={state?.values?.role ?? "staff"}
            className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs">
            {roles.map((r) => <option key={r} value={r}>{t(ROLE_LABELS[r])}</option>)}
          </select>
        </div>
        <SubmitButton pendingText="Inviting…">Send invite</SubmitButton>
      </div>
    </form>
  );
}
