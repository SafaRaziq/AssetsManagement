"use client";

import { useActionState, useState } from "react";
import { Pencil } from "lucide-react";
import { editMember } from "@/app/(app)/settings/members/actions";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { NewPasswordField } from "@/components/forms/new-password-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/components/i18n/language-provider";

type Props = {
  memberId: string;
  fullName: string;
  email: string;
  jobTitle: string;
};

/** "Edit" button + pop-up form to change a member's name, job title or password. */
export function EditMemberDialog({ memberId, fullName, email, jobTitle }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline"><Pencil /> {t("Edit")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Edit user")}</DialogTitle>
          <DialogDescription>{email}</DialogDescription>
        </DialogHeader>
        {/* Rendered only while open, so every opening starts with a fresh form. */}
        {open && <EditMemberForm memberId={memberId} fullName={fullName} jobTitle={jobTitle} />}
      </DialogContent>
    </Dialog>
  );
}

function EditMemberForm({ memberId, fullName, jobTitle }: Omit<Props, "email">) {
  const t = useT();
  const [state, formAction] = useActionState(editMember, undefined);

  return (
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="memberId" value={memberId} />
      <div className="grid gap-2">
        <Label htmlFor="edit-fullName">{t("Full name")}</Label>
        <Input id="edit-fullName" name="fullName" required defaultValue={state?.values?.fullName ?? fullName} />
        <FieldError state={state} name="fullName" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="edit-jobTitle">{t("Job title")}</Label>
        <Input id="edit-jobTitle" name="jobTitle" defaultValue={state?.values?.jobTitle ?? jobTitle} />
        <FieldError state={state} name="jobTitle" />
      </div>
      {/* key: emptied again after a successful save. */}
      <NewPasswordField key={state?.success} id="edit-newPassword" name="newPassword" label="New password" optional
        hint="Leave empty to keep the current password" serverError={state?.fieldErrors?.newPassword?.[0]} />
      <SubmitButton className="w-fit" pendingText="Saving…">Save changes</SubmitButton>
    </form>
  );
}
