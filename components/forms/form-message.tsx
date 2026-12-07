import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { FormState } from "@/lib/form";

/** Shows the general error or success message returned by a Server Action. */
export function FormMessage({ state }: { state: FormState }) {
  if (state?.error) {
    return (
      <Alert variant="destructive">
        <AlertCircle />
        <AlertDescription>{state.error}</AlertDescription>
      </Alert>
    );
  }
  if (state?.success) {
    return (
      <Alert>
        <CheckCircle2 />
        <AlertDescription>{state.success}</AlertDescription>
      </Alert>
    );
  }
  return null;
}

/** Error text shown under one input. */
export function FieldError({ state, name }: { state: FormState; name: string }) {
  const message = state?.fieldErrors?.[name]?.[0];
  if (!message) return null;
  return <p className="text-sm text-destructive">{message}</p>;
}
