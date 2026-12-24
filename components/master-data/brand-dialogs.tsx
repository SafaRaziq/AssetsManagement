"use client";

import { ImageIcon, Pencil, Plus } from "lucide-react";
import { saveBrand, saveModel } from "@/app/(app)/master-data/actions";
import { FormDialog } from "@/components/master-data/form-dialog";
import { FieldError } from "@/components/forms/form-message";
import { CheckboxField, TextField } from "@/components/master-data/fields";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SECTIONS, type AssetSection } from "@/lib/assets";
import { LOGO_TYPES } from "@/lib/brands";

type Row = { id: string; name: string; is_active: boolean };

/**
 * "Add brand" (no `brand`) or "Edit" (with `brand`).
 * The section checkboxes decide where the brand is offered in the asset form:
 * Toyota only for Company vehicles, HP for IT assets AND Office equipment, etc.
 * The optional logo (PNG/JPG/WebP, max 1 MB) is shown beside the brand name.
 */
export function BrandDialog({ brand, triggerClassName }: {
  brand?: Row & { sections: AssetSection[]; logoUrl?: string };
  /** Set = the Edit button is a small round pencil with these classes (used on the brand picture card). */
  triggerClassName?: string;
}) {
  const t = useT();
  return (
    <FormDialog
      title={brand ? "Edit brand" : "Add brand"}
      trigger={brand
        ? triggerClassName
          ? <Button size="icon" variant="outline" className={triggerClassName} aria-label={t("Edit {name}", { name: brand.name })} title={t("Edit")}><Pencil /></Button>
          : <Button size="sm" variant="outline"><Pencil /> {t("Edit")}</Button>
        : <Button><Plus /> {t("Add brand")}</Button>}
      action={saveBrand}
      submitLabel={brand ? "Save changes" : "Add brand"}
    >
      {(state) => (
        <>
          <input type="hidden" name="id" value={brand?.id ?? ""} />
          <TextField name="name" label="Brand" state={state} required defaultValue={brand?.name}
            placeholder="e.g. Dell, HP, Toyota" />
          <div className="grid gap-2">
            <Label htmlFor="f-logo">{t("Logo (optional)")}</Label>
            <div className="flex items-center gap-3">
              {/* The current logo, or an empty slot. */}
              <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white">
                {brand?.logoUrl
                  // eslint-disable-next-line @next/next/no-img-element -- signed Storage URL, not a static image
                  ? <img src={brand.logoUrl} alt="" className="size-full object-contain p-1" />
                  : <ImageIcon className="size-5 text-muted-foreground" />}
              </span>
              <Input id="f-logo" name="logo" type="file" accept={LOGO_TYPES.join(",")} />
            </div>
            <p className="text-xs text-muted-foreground">{t("PNG, JPG or WebP, max 1 MB. A square logo looks best.")}</p>
            <FieldError state={state} name="logo" />
            {brand?.logoUrl && (
              <CheckboxField name="removeLogo" label="Remove the logo" state={state} />
            )}
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">{t("Used in these sections")}</legend>
            {SECTIONS.map((sec) => {
              // After an error: what was ticked ("it,vehicle"); otherwise the saved sections (new brand: IT).
              const ticked = state?.values
                ? (state.values.sections ?? "").split(",").includes(sec.value)
                : (brand?.sections ?? ["it"]).includes(sec.value);
              return (
                <label key={sec.value} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="sections" value={sec.value} defaultChecked={ticked}
                    className="size-4 accent-primary" />
                  {t(sec.label)}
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
  const t = useT();
  return (
    <FormDialog
      title={t(model ? "Edit {name} model" : "Add {name} model", { name: brand.name })}
      trigger={model
        ? <Button size="sm" variant="ghost"><Pencil /> {t("Edit")}</Button>
        : <Button size="sm" variant="ghost"><Plus /> {t("Add model")}</Button>}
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
