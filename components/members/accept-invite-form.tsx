"use client";

import { useActionState } from "react";
import { acceptInvitation } from "@/app/invite/[token]/actions";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";

export function AcceptInviteForm({ token }: { token: string }) {
  const [state, formAction] = useActionState(acceptInvitation, undefined);
  return (
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="token" value={token} />
      <SubmitButton className="w-full" pendingText="Joining…">Accept invitation</SubmitButton>
    </form>
  );
}
