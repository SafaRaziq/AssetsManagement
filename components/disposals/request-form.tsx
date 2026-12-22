"use client";

import { useActionState, useState } from "react";
import { requestDisposal } from "@/app/(app)/disposals/actions";
import { AssetPicker } from "@/components/assets/asset-picker";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { StepForm } from "@/components/forms/step-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { useT } from "@/components/i18n/language-provider";
import { TextAreaField, TextField } from "@/components/master-data/fields";
import { Label } from "@/components/ui/label";
import type { PickerAsset } from "@/lib/asset-picker";
import { DISPOSAL_METHODS, DISPOSAL_METHOD_HINTS, DISPOSAL_METHOD_LABELS, type DisposalMethod } from "@/lib/disposal";
import { cn } from "@/lib/utils";

type Props = {
  /** Assets to choose from (when the form was not opened from one asset). */
  assets: PickerAsset[];
  /** The asset is already known (opened with "Request disposal" on its page). */
  fixedAsset?: { id: string; label: string };
  currency: string;
};

/**
 * Step 1 of the disposal workflow: which asset, how, why, and roughly what it
 * is worth. After sending, an Administrator has to approve it.
 */
export function DisposalRequestForm({ assets, fixedAsset, currency }: Props) {
  const t = useT();
  const [state, formAction] = useActionState(requestDisposal, undefined);
  const v = (name: string) => state?.values?.[name] ?? "";
  // The chosen method, to show its explanation.
  const [method, setMethod] = useState<DisposalMethod | "">((v("method") as DisposalMethod) || "");

  return (
    <StepForm
      action={formAction}
      state={state}
      before={<FormMessage state={state} />}
      submit={<SubmitButton pendingText="Sending…">Send for approval</SubmitButton>}
      steps={[
        {
          title: "Asset",
          description: t("Which asset should be disposed of?"),
          fields: ["assetId"],
          content: <>
      <div className="grid gap-2">
        <Label htmlFor="f-assetId">Asset</Label>
        {fixedAsset ? (
          <>
            <p className="text-sm">{fixedAsset.label}</p>
            <input type="hidden" name="assetId" value={fixedAsset.id} />
          </>
        ) : (
          // Category first, then type to search (components/assets/asset-picker.tsx).
          <AssetPicker key={v("assetId")} assets={assets} required defaultValue={v("assetId")} />
        )}
        <FieldError state={state} name="assetId" />
      </div>

          </>,
        },
        {
          title: "Method",
          description: t("Choose one. Each has a short explanation."),
          fields: ["method"],
          content: <>
      {/* The five methods as big radio buttons, each with a one-line explanation. */}
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">How will it be disposed of?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {DISPOSAL_METHODS.map((m) => (
            <label key={m}
              className={cn("flex cursor-pointer gap-3 rounded-md border p-3 text-sm transition-colors hover:bg-muted/50",
                method === m && "border-primary bg-primary/5")}>
              <input type="radio" name="method" value={m} required checked={method === m} onChange={() => setMethod(m)}
                className="mt-0.5 accent-primary" />
              <span>
                <span className="block font-medium">{DISPOSAL_METHOD_LABELS[m]}</span>
                <span className="block text-xs text-muted-foreground">{DISPOSAL_METHOD_HINTS[m]}</span>
              </span>
            </label>
          ))}
        </div>
        <FieldError state={state} name="method" />
      </fieldset>

          </>,
        },
        {
          title: "Reason & value",
          description: t("Why it should go, and what it may still be worth. An Administrator approves it after you send it."),
          fields: ["reason", "estimatedValue"],
          content: <>
      <TextAreaField name="reason" label="Why should it go?" state={state} defaultValue="" required maxLength={1000}
        placeholder="e.g. Battery swollen and the laptop is 6 years old; repair costs more than a new one." />
      <TextField name="estimatedValue" label={`Estimated value in ${currency} (optional)`} state={state}
        defaultValue="" inputMode="decimal" placeholder="e.g. 200.00" className="sm:max-w-xs"
        hint="What you expect to get for it. Leave empty if nothing." />

          </>,
        },
      ]}
    />
  );
}
