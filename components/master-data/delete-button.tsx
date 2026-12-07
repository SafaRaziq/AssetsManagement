"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  /** Server Action with the row id already bound, e.g. deleteDepartment.bind(null, id). */
  action: () => Promise<{ error?: string }>;
  /** Question shown in the browser's confirmation box. */
  confirmMessage: string;
  label?: string;
};

/** Small "Delete" button: asks for confirmation, runs the action, shows any error. */
export function DeleteButton({ action, confirmMessage, label = "Delete" }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  return (
    <span className="inline-flex flex-col items-end">
      <Button
        size="sm"
        variant="ghost"
        className="text-destructive"
        disabled={pending}
        onClick={() => {
          if (!confirm(confirmMessage)) return;
          setError(undefined);
          startTransition(async () => {
            const result = await action();
            if (result?.error) setError(result.error);
          });
        }}
      >
        <Trash2 /> {label}
      </Button>
      {error && <span className="max-w-56 text-right text-xs whitespace-normal text-destructive">{error}</span>}
    </span>
  );
}
