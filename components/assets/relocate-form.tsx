"use client";

import { useActionState, useState } from "react";
import { relocateAsset } from "@/app/(app)/assets/actions";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { AssetPicker } from "@/components/assets/asset-picker";
import { HolderSelect, holderValue } from "@/components/assets/holder-select";
import { SelectField, TextField } from "@/components/master-data/fields";
import { useT } from "@/components/i18n/language-provider";
import { Label } from "@/components/ui/label";
import type { PickerAsset } from "@/lib/asset-picker";

type Option = { value: string; label: string };
export type RelocatableAsset = PickerAsset & {
  /** "Ahmad Izzat at HQ Shah Alam › Open office" */
  current: string;
};

type Props = {
  assets: RelocatableAsset[];
  employees: Option[];
  /** Departments, for shared assets (printer, Wi-Fi...). */
  departments: Option[];
  locations: Option[];
  /** Pre-selected asset (from the asset page's "Relocate" button). */
  defaultAssetId?: string;
};

/**
 * Relocate form. Choosing an asset shows where it is now and fills in its
 * current holder and location, so you only change what moves.
 * The new holder is a person or a whole department (shared asset);
 * "Nobody (return to store)" gives the asset back.
 */
export function RelocateForm({ assets, employees, departments, locations, defaultAssetId }: Props) {
  const t = useT();
  const [state, formAction] = useActionState(relocateAsset, undefined);
  const [assetId, setAssetId] = useState(defaultAssetId ?? "");
  const asset = assets.find((a) => a.id === assetId);
  const today = new Date().toISOString().slice(0, 10);

  return (
    // key: after a success the form is re-created (fields emptied, current values refreshed).
    <form key={state?.success} action={formAction} className="grid gap-4">
      <FormMessage state={state} />

      <div className="grid gap-2">
        <Label htmlFor="f-assetId">{t("Asset")}</Label>
        {/* Category first, then type to search (components/assets/asset-picker.tsx). */}
        <AssetPicker key={state?.values?.assetId ?? assetId} assets={assets} required
          defaultValue={state?.values?.assetId ?? assetId} onChange={setAssetId} />
        {asset && <p className="text-sm text-muted-foreground">{t("Currently: {where}", { where: asset.current })}</p>}
        <FieldError state={state} name="assetId" />
      </div>

      {/* key = asset: picking another asset refills these with ITS current values. */}
      <div key={assetId} className="grid gap-4 sm:grid-cols-2">
        <HolderSelect name="toHolder" label="New holder" state={state}
          defaultValue={holderValue(asset?.employeeId, asset?.departmentId)}
          departments={departments} employees={employees} nobodyLabel="— Nobody (return to store) —" />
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
