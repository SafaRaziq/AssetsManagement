"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";
import { sendMessage } from "@/app/(app)/notifications/actions";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextAreaField, TextField, selectClass } from "@/components/master-data/fields";
import { Label } from "@/components/ui/label";
import { ROLES, ROLE_LABELS } from "@/lib/permissions";
import { useT } from "@/components/i18n/language-provider";

/**
 * The "Send message" form (inside a pop-up on /notifications, Administrators only).
 * Recipients are ONE select with three groups: everyone, everyone with a role,
 * or one person. The message arrives in their notifications (the bell).
 */
export function SendMessageForm({ members }: { members: { userId: string; name: string; roleLabel: string }[] }) {
  const t = useT();
  const [state, action] = useActionState(sendMessage, undefined);
  const to = state?.values?.to ?? "all";

  return (
    // After a successful send the subject and message are cleared (React resets
    // the form), and "To" keeps its choice so the next message is quick.
    <form action={action} className="grid gap-4">
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="f-to">{t("To")}</Label>
        <select key={to} id="f-to" name="to" defaultValue={to} className={selectClass}>
          <option value="all">Everyone</option>
          <optgroup label="Everyone with the role">
            {ROLES.map((r) => <option key={r} value={`role:${r}`}>{t(ROLE_LABELS[r])}</option>)}
          </optgroup>
          <optgroup label="One person">
            {members.map((m) => <option key={m.userId} value={`user:${m.userId}`}>{m.name} ({m.roleLabel})</option>)}
          </optgroup>
        </select>
        <FieldError state={state} name="to" />
      </div>
      <TextField name="title" label="Subject" state={state} required maxLength={120}
        placeholder="e.g. Laptop audit on Friday" />
      <TextAreaField name="body" label="Message" state={state} required maxLength={2000} rows={5}
        placeholder={t("Write your message…")} />
      <div>
        <SubmitButton pendingText="Sending…"><Send /> {t("Send message")}</SubmitButton>
      </div>
    </form>
  );
}
