"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  /** Server Action with the row id already bound, e.g. deleteDepartment.bind(null, id). */
  action: () => Promise<{ error?: string }>;
  /** Question shown in the browser's confirmation box. */
  confirmMessage: string;
  label?: string;
  /** Extra classes for the button, e.g. a round icon-only look on a picture card. */
  className?: string;
  /** Show only the bin icon (the label is still read out to screen readers). */
  iconOnly?: boolean;
};

/**
 * Small "Delete" button: asks for confirmation, runs the action, shows any error.
 * label, confirmMessage and the error are English keys, translated here (lib/i18n);
 * a confirmMessage with a name in it should already be translated by the caller.
 */
export function DeleteButton({ action, confirmMessage, label: labelKey = "Delete", className, iconOnly }: Props) {
  const t = useT();
  const label = t(labelKey);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  return (
    <span className="inline-flex flex-col items-end">
      <Button
        size={iconOnly ? "icon" : "sm"}
        variant="ghost"
        className={cn("text-destructive", className)}
        aria-label={iconOnly ? label : undefined}
        title={iconOnly ? label : undefined}
        disabled={pending}
        onClick={() => {
          if (!confirm(t(confirmMessage))) return;
          setError(undefined);
          startTransition(async () => {
            const result = await action();
            if (result?.error) setError(result.error);
          });
        }}
      >
        <Trash2 /> {!iconOnly && label}
      </Button>
      {error && <span className="max-w-56 text-right text-xs whitespace-normal text-destructive">{t(error)}</span>}
    </span>
  );
}
