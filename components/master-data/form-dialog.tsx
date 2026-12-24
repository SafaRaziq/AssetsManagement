"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { useT } from "@/components/i18n/language-provider";
import type { FormState } from "@/lib/form";

type Props = {
  title: string;
  description?: string;
  /** The button that opens the dialog, e.g. <Button>Add department</Button>. */
  trigger: React.ReactNode;
  /** Server Action that saves the form. */
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  /** The form fields. Gets the last result, to show errors and keep typed values. */
  children: (state: FormState) => React.ReactNode;
};

/**
 * Reusable "pop-up form": a button opens a dialog with a form; on success the
 * dialog closes and the page (refreshed by revalidatePath) shows the change.
 * Used for adding and editing departments, locations, categories and fields.
 * Title, description and button text are English keys, translated here (lib/i18n).
 */
export function FormDialog({ title, description, trigger, action, submitLabel, children }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t(title)}</DialogTitle>
          {description && <DialogDescription>{t(description)}</DialogDescription>}
        </DialogHeader>
        {/* Only rendered while open, so each opening starts with a fresh form. */}
        {open && (
          <DialogForm action={action} submitLabel={submitLabel} onSaved={() => setOpen(false)}>
            {children}
          </DialogForm>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DialogForm({
  action, submitLabel, onSaved, children,
}: Pick<Props, "action" | "submitLabel" | "children"> & { onSaved: () => void }) {
  const [state, formAction] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await action(prev, formData);
    if (result?.success) onSaved(); // close the dialog
    return result;
  }, undefined);

  return (
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      {children(state)}
      <SubmitButton className="w-fit" pendingText="Saving…">{submitLabel /* translated by SubmitButton */}</SubmitButton>
    </form>
  );
}
