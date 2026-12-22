"use client";

import { useFormStatus } from "react-dom";
import { MorphLoader } from "@/components/app/morph-loader";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/i18n/language-provider";

/** A submit button that shows the morphing shape while its form's Server Action runs. */
export function SubmitButton({
  children,
  pendingText,
  ...props
}: React.ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  const t = useT();
  return (
    <Button type="submit" disabled={pending || props.disabled} {...props}>
      {pending && <MorphLoader size="sm" tone="current" />}
      {pending && pendingText ? t(pendingText) : typeof children === "string" ? t(children) : children}
    </Button>
  );
}
