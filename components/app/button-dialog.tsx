"use client";

import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";

/**
 * A button that opens a pop-up with any content (usually a form).
 * Keeps pages short: big forms that are used now and then (e.g. "Add user")
 * stay hidden until you need them. The form inside shows its own messages, so
 * the pop-up stays open after saving (you close it with × or Esc).
 */
export function ButtonDialog({
  trigger, title, description, children,
}: { trigger: React.ReactNode; title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
