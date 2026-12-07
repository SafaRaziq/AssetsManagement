"use client";

import { useActionState, useState } from "react";
import { relocateAsset } from "@/app/(app)/assets/actions";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { SelectField, TextField, selectClass } from "@/components/master-data/fields";
import { Label } from "@/components/ui/label";

type Option = { value: string; label: string };
export type RelocatableAsset = Option & {
  employeeId: string | null;
  locationId: string | null;
  /** "Ahmad Izzat at HQ › Petaling" */
  current: string;
};

type Props = {
  assets: RelocatableAsset[];
  employees: Option[];
  locations: Option[];
  /** Pre-selected asset (from the asset page's "Relocate" button). */
  defaultAssetId?: string;
};

/**
 * Relocate form. Choosing an asset shows where it is now and fills in its
 * current holder and location, so you only change what moves.
 * "Nobody (return to store)" gives the asset back.
 */
export function RelocateForm({ assets, employees, locations, defaultAssetId }: Props) {
  const [state, formAction] = useActionState(relocateAsset, undefined);
  const [assetId, setAssetId] = useState(defaultAssetId ?? "");
  const asset = assets.find((a) => a.value === assetId);
  const today = new Date().toISOString().slice(0, 10);

  return (
    // key: after a success the form is re-created (fields emptied, current values refreshed).
    <form key={state?.success} action={formAction} className="grid gap-4">
      <FormMessage state={state} />

      <div className="grid gap-2">
        <Label htmlFor="f-assetId">Asset</Label>
        {/* Uncontrolled + key: see components/master-data/fields.tsx */}
        <select key={state?.values?.assetId ?? assetId} id="f-assetId" name="assetId" required
          defaultValue={state?.values?.assetId ?? assetId} onChange={(e) => setAssetId(e.target.value)}
          className={selectClass}>
          <option value="" disabled>— Choose an asset —</option>
          {assets.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </select>
        {asset && <p className="text-sm text-muted-foreground">Currently: {asset.current}</p>}
        <FieldError state={state} name="assetId" />
      </div>

      {/* key = asset: picking another asset refills these with ITS current values. */}
      <div key={assetId} className="grid gap-4 sm:grid-cols-2">
        <SelectField name="toEmployeeId" label="New holder" state={state} defaultValue={asset?.employeeId ?? ""}
          options={[{ value: "", label: "— Nobody (return to store) —" }, ...employees]} />
        <SelectField name="toLocationId" label="New location" state={state} defaultValue={asset?.locationId ?? ""}
          options={[{ value: "", label: "— No location —" }, ...locations]} />
        <TextField name="movedAt" label="Date of the move" type="date" state={state} defaultValue={today} max={today} required />
        <TextField name="reason" label="Reason (optional)" state={state} defaultValue=""
          placeholder="e.g. Transfer to Klang office, staff resigned" />
      </div>

      <SubmitButton className="w-fit" pendingText="Saving…">Save relocation</SubmitButton>
    </form>
  );
}
