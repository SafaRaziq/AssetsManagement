"use client";

import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { useT } from "@/components/i18n/language-provider";

/**
 * A button that opens a pop-up with any content (usually a form).
 * Keeps pages short: big forms that are used now and then (e.g. "Add user")
 * stay hidden until you need them. The form inside shows its own messages, so
 * the pop-up stays open after saving (you close it with × or Esc).
 * Title and a text description are English keys, translated here (lib/i18n).
 */
export function ButtonDialog({
  trigger, title, description, children,
}: { trigger: React.ReactNode; title: string; description?: React.ReactNode; children: React.ReactNode }) {
  const t = useT();
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t(title)}</DialogTitle>
          {description && <DialogDescription>{typeof description === "string" ? t(description) : description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
