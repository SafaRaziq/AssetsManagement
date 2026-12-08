"use client";

import { useActionState } from "react";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/form";
import { CURRENCIES } from "@/lib/validations/organization";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  defaults?: { name?: string; currency?: string; assetTagPrefix?: string };
  readOnly?: boolean;
};

/** Used both for first-time setup (/setup) and editing (Company settings) the company. */
export function OrganizationForm({ action, submitLabel, defaults, readOnly }: Props) {
  const [state, formAction] = useActionState(action, undefined);
  const v = { ...defaults, ...state?.values };

  return (
    <form action={formAction} className="grid gap-4">
      <FormMessage state={state} />
      <fieldset disabled={readOnly} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="name">Company name</Label>
          <Input id="name" name="name" required placeholder="e.g. Acme Trading Sdn Bhd" defaultValue={v.name} />
          <FieldError state={state} name="name" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="currency">Currency</Label>
            {/* key: see components/master-data/fields.tsx (keeps the chosen option after an error) */}
            <select
              key={v.currency ?? "MYR"}
              id="currency"
              name="currency"
              defaultValue={v.currency ?? "MYR"}
              className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <FieldError state={state} name="currency" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="assetTagPrefix">Asset tag prefix</Label>
            <Input id="assetTagPrefix" name="assetTagPrefix" required maxLength={10}
              className="uppercase" defaultValue={v.assetTagPrefix ?? "AST"} />
            <p className="text-xs text-muted-foreground">Asset tags will look like {(v.assetTagPrefix ?? "AST").toUpperCase()}-00001</p>
            <FieldError state={state} name="assetTagPrefix" />
          </div>
        </div>
      </fieldset>
      {!readOnly && <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>}
    </form>
  );
}
