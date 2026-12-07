"use client";

import { Pencil, Plus } from "lucide-react";
import { saveBrand, saveModel } from "@/app/(app)/master-data/actions";
import { FormDialog } from "@/components/master-data/form-dialog";
import { CheckboxField, TextField } from "@/components/master-data/fields";
import { Button } from "@/components/ui/button";

type Row = { id: string; name: string; is_active: boolean };

/** "Add brand" (no `brand`) or "Edit" (with `brand`). */
export function BrandDialog({ brand }: { brand?: Row }) {
  return (
    <FormDialog
      title={brand ? "Edit brand" : "Add brand"}
      trigger={brand
        ? <Button size="sm" variant="outline"><Pencil /> Edit</Button>
        : <Button><Plus /> Add brand</Button>}
      action={saveBrand}
      submitLabel={brand ? "Save changes" : "Add brand"}
    >
      {(state) => (
        <>
          <input type="hidden" name="id" value={brand?.id ?? ""} />
          <TextField name="name" label="Brand" state={state} required defaultValue={brand?.name}
            placeholder="e.g. Dell, HP, Toyota" />
          <CheckboxField name="isActive" label="Active" state={state} defaultChecked={brand?.is_active ?? true}
            hint="Inactive brands are kept for history but can't be chosen for new assets." />
        </>
      )}
    </FormDialog>
  );
}

/** "Add model" to a brand, or "Edit" an existing model. */
export function ModelDialog({ brand, model }: { brand: { id: string; name: string }; model?: Row }) {
  return (
    <FormDialog
      title={model ? `Edit ${brand.name} model` : `Add ${brand.name} model`}
      trigger={model
        ? <Button size="sm" variant="ghost"><Pencil /> Edit</Button>
        : <Button size="sm" variant="ghost"><Plus /> Add model</Button>}
      action={saveModel}
      submitLabel={model ? "Save changes" : "Add model"}
    >
      {(state) => (
        <>
          <input type="hidden" name="id" value={model?.id ?? ""} />
          <input type="hidden" name="brandId" value={brand.id} />
          <TextField name="name" label="Model" state={state} required defaultValue={model?.name}
            placeholder="e.g. Latitude 3430" />
          <CheckboxField name="isActive" label="Active" state={state} defaultChecked={model?.is_active ?? true} />
        </>
      )}
    </FormDialog>
  );
}
