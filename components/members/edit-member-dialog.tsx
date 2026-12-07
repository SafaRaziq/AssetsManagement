"use client";

import { useActionState, useState } from "react";
import { Pencil } from "lucide-react";
import { editMember } from "@/app/(app)/settings/members/actions";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { PasswordInput } from "@/components/forms/password-input";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Props = {
  memberId: string;
  fullName: string;
  email: string;
  jobTitle: string;
};

/** "Edit" button + pop-up form to change a member's name, job title or password. */
export function EditMemberDialog({ memberId, fullName, email, jobTitle }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline"><Pencil /> Edit</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit user</DialogTitle>
          <DialogDescription>{email}</DialogDescription>
        </DialogHeader>
        {/* Rendered only while open, so every opening starts with a fresh form. */}
        {open && <EditMemberForm memberId={memberId} fullName={fullName} jobTitle={jobTitle} />}
      </DialogContent>
    </Dialog>
  );
}

function EditMemberForm({ memberId, fullName, jobTitle }: Omit<Props, "email">) {
  const [state, formAction] = useActionState(editMember, undefined);

  return (
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="memberId" value={memberId} />
      <div className="grid gap-2">
        <Label htmlFor="edit-fullName">Full name</Label>
        <Input id="edit-fullName" name="fullName" required defaultValue={state?.values?.fullName ?? fullName} />
        <FieldError state={state} name="fullName" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="edit-jobTitle">Job title</Label>
        <Input id="edit-jobTitle" name="jobTitle" defaultValue={state?.values?.jobTitle ?? jobTitle} />
        <FieldError state={state} name="jobTitle" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="edit-newPassword">New password</Label>
        <PasswordInput id="edit-newPassword" name="newPassword" autoComplete="new-password"
          placeholder="Leave empty to keep the current password" />
        <FieldError state={state} name="newPassword" />
      </div>
      <SubmitButton className="w-fit" pendingText="Saving…">Save changes</SubmitButton>
    </form>
  );
}
