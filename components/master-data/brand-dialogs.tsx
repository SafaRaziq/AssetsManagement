"use client";

import { Pencil, Plus } from "lucide-react";
import { saveBrand, saveModel } from "@/app/(app)/master-data/actions";
import { FormDialog } from "@/components/master-data/form-dialog";
import { FieldError } from "@/components/forms/form-message";
import { CheckboxField, TextField } from "@/components/master-data/fields";
import { Button } from "@/components/ui/button";
import { SECTIONS, type AssetSection } from "@/lib/assets";

type Row = { id: string; name: string; is_active: boolean };

/**
 * "Add brand" (no `brand`) or "Edit" (with `brand`).
 * The section checkboxes decide where the brand is offered in the asset form:
 * Toyota only for Company vehicles, HP for IT assets AND Office equipment, etc.
 */
export function BrandDialog({ brand }: { brand?: Row & { sections: AssetSection[] } }) {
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
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Used in these sections</legend>
            {SECTIONS.map((sec) => {
              // After an error: what was ticked ("it,vehicle"); otherwise the saved sections (new brand: IT).
              const ticked = state?.values
                ? (state.values.sections ?? "").split(",").includes(sec.value)
                : (brand?.sections ?? ["it"]).includes(sec.value);
              return (
                <label key={sec.value} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="sections" value={sec.value} defaultChecked={ticked}
                    className="size-4 accent-primary" />
                  {sec.label}
                </label>
              );
            })}
            <FieldError state={state} name="sections" />
          </fieldset>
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
