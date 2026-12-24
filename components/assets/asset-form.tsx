"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveAsset } from "@/app/(app)/assets/actions";
import { quickAddBrand, quickAddModel } from "@/app/(app)/master-data/actions";
import { HolderSelect } from "@/components/assets/holder-select";
import { QuickAdd } from "@/components/assets/quick-add";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { MoneyField } from "@/components/forms/money-field";
import { StepForm } from "@/components/forms/step-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { useT } from "@/components/i18n/language-provider";
import { CheckboxField, SelectField, TextAreaField, TextField, selectClass } from "@/components/master-data/fields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { EDITABLE_STATUSES, NO_SECTION_HINTS, STATUS_LABELS, sectionInfo, statusChoices, type AssetSection, type AssetStatus } from "@/lib/assets";
import type { Json, Tables } from "@/lib/types";

export type FieldDefinition = Pick<
  Tables<"custom_field_definitions">,
  "id" | "category_id" | "field_key" | "label" | "field_type" | "options" | "is_required"
>;
type Option = { value: string; label: string };

type Props = {
  /** The asset being edited (omit to create a new one). */
  asset?: Pick<
    Tables<"assets">,
    | "id" | "asset_tag" | "name" | "category_id" | "department_id" | "location_id" | "status" | "serial_number"
    | "old_tag" | "brand_id" | "model_id"
    | "purchase_date" | "purchase_cost" | "supplier" | "warranty_expiry" | "notes" | "custom_fields"
    | "requestable" | "assigned_employee_id" | "assigned_department_id"
  >;
  /** Categories with their section (IT, vehicle, ...). */
  categories: (Option & { section: AssetSection })[];
  departments: Option[];
  locations: Option[];
  /** All brands with the sections they belong to; the form shows those of the category's section. */
  brands: (Option & { sections: AssetSection[] })[];
  /** All models; the form shows only those of the chosen brand. */
  models: (Option & { brandId: string })[];
  /** Active employees, for "Assign to" when creating an asset. */
  employees: Option[];
  /** Active custom field definitions of ALL categories; the form shows those of the chosen one. */
  fields: FieldDefinition[];
  currency: string;
  /** Signed URL of the current photo, if any. */
  photoUrl?: string | null;
};

/**
 * Create / edit form for an asset, in 4 small steps (components/forms/step-form.tsx):
 *   1 What is it?  2 Where & who  3 Purchase & details  4 Photo & notes
 * The "Details for <category>" fields in step 3 change when another category is
 * chosen, because every category has its own custom fields (Master data → Categories).
 */
export function AssetForm({
  asset, categories, departments, locations, brands: savedBrands, models: savedModels, employees, fields, currency, photoUrl,
}: Props) {
  const t = useT();
  const [state, formAction] = useActionState(saveAsset, undefined);
  // The chosen category is kept in React state so the custom fields can follow it.
  const [categoryId, setCategoryId] = useState(asset?.category_id ?? (categories.length === 1 ? categories[0].value : ""));
  // Same idea for the brand: the Model list only shows the chosen brand's models.
  const [brandId, setBrandId] = useState(asset?.brand_id ?? "");
  // Brands / models added right here with "+ New brand" / "+ New model" (see QuickAdd).
  const [addedBrands, setAddedBrands] = useState<(Option & { sections: AssetSection[] })[]>([]);
  const [addedModels, setAddedModels] = useState<(Option & { brandId: string })[]>([]);
  // A model just added is selected in the Model list.
  const [pickedModelId, setPickedModelId] = useState<string | null>(null);
  // A brand added here wins over the saved copy (it may have just got this section added).
  const brands = [...savedBrands.filter((s) => !addedBrands.some((b) => b.value === s.value)), ...addedBrands];
  const models = [...savedModels, ...addedModels.filter((m) => !savedModels.some((s) => s.value === m.value))];
  const brandModels = models.filter((m) => m.brandId === brandId).sort((x, y) => x.label.localeCompare(y.label));

  // Only brands of the chosen category's section: a laptop (IT) never gets "Toyota".
  // The asset's current brand stays in the list when editing, even if it doesn't fit.
  const section = categories.find((c) => c.value === categoryId)?.section;
  const sectionBrands = brands
    .filter((b) => (section && b.sections.includes(section)) || b.value === asset?.brand_id)
    .sort((x, y) => x.label.localeCompare(y.label));
  const brandFits = !brandId || sectionBrands.some((b) => b.value === brandId);
  // Placeholder examples that fit the chosen category's section (SECTIONS in lib/assets.ts).
  const hints = section ? sectionInfo(section).hints : NO_SECTION_HINTS;

  const saved = (asset?.custom_fields ?? {}) as Record<string, Json>;
  const categoryFields = fields.filter((f) => f.category_id === categoryId);
  const categoryName = categories.find((c) => c.value === categoryId)?.label;
  // "Disposed" is set by its workflow, not by this form.
  const statusEditable = !asset || (EDITABLE_STATUSES as readonly AssetStatus[]).includes(asset.status);
  // Held by a person or a department -> In use / Damaged / Lost; nobody -> Available / ...
  const hasHolder = Boolean(asset?.assigned_employee_id || asset?.assigned_department_id);
  const choices = statusChoices(hasHolder);

  // Field names per step: after a server error the form opens the step with the problem.
  const customNames = categoryFields.map((f) => `cf_${f.field_key}`);

  return (
    <StepForm
      action={formAction}
      state={state}
      // Editing: Save is on every step (often only one field changes).
      submitOnEveryStep={Boolean(asset)}
      before={<>
        <input type="hidden" name="id" value={asset?.id ?? ""} />
        <FormMessage state={state} />
      </>}
      submit={<SubmitButton pendingText="Saving…">{asset ? "Save changes" : "Create asset"}</SubmitButton>}
      cancel={<Button variant="ghost" asChild><Link href={asset ? `/assets/${asset.id}` : "/assets"}>{t("Cancel")}</Link></Button>}
      steps={[
        {
          title: "What is it?",
          description: asset
            ? <>{t("Asset tag")} <span className="font-mono">{asset.asset_tag}</span> ({t("fixed")}).</>
            : t("Name and category first. The asset tag (e.g. AST-00001) is created automatically when you save."),
          fields: ["name", "categoryId", "brandId", "modelId", "serialNumber", "oldTag"],
          content: <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextField name="name" label="Name" state={state} required defaultValue={asset?.name}
            placeholder={hints.name} className="sm:col-span-2" />

          <div className="grid gap-2">
            <Label htmlFor="f-categoryId">Category</Label>
            {/* Uncontrolled + key (same fix as components/master-data/fields.tsx): after a
                failed save React resets the form, and the key makes the select come back
                with the submitted category. onChange only tells React which custom
                fields to show. */}
            <select key={state?.values?.categoryId ?? categoryId} id="f-categoryId" name="categoryId"
              required defaultValue={state?.values?.categoryId ?? categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                // A brand from another section no longer fits: start again.
                const newSection = categories.find((c) => c.value === e.target.value)?.section;
                const keep = brands.some((b) => b.value === brandId && newSection && b.sections.includes(newSection));
                if (!keep) setBrandId("");
                setPickedModelId(null);
              }} className={selectClass}>
              <option value="" disabled>— Choose a category —</option>
              {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <FieldError state={state} name="categoryId" />
          </div>

          <div className="grid content-start gap-2">
            <Label htmlFor="f-brandId">Brand</Label>
            {/* key + onChange: same pattern as Category above */}
            {/* key includes the category, so the list is rebuilt when the category changes. */}
            <select key={`${categoryId}-${brandFits ? brandId : ""}`} id="f-brandId" name="brandId"
              defaultValue={brandFits ? brandId : ""} onChange={(e) => { setBrandId(e.target.value); setPickedModelId(null); }}
              disabled={!categoryId} className={selectClass}>
              <option value="">{categoryId ? "— None —" : "— Choose a category first —"}</option>
              {sectionBrands.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
            </select>
            {/* Not in the list? Add it here, it is selected at once. */}
            {categoryId && section && (
              <QuickAdd label="brand" placeholder="e.g. Lenovo" onAdd={async (name) => {
                const result = await quickAddBrand(name, section);
                if (result.error || !result.id) return result.error ?? "Could not add the brand.";
                const id = result.id;
                setAddedBrands((list) => [...list, { value: id, label: result.name ?? name, sections: [section] }]);
                setBrandId(id);
                setPickedModelId(null);
              }} />
            )}
            {categoryId && sectionBrands.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No brands for this section yet. Use “+ New brand”.
              </p>
            )}
            <FieldError state={state} name="brandId" />
          </div>
          <div className="grid content-start gap-2">
            {/* key includes the brand: choosing another brand starts the model list fresh
                (and the model just added, so it shows up selected). */}
            <SelectField key={`model-${brandId}-${pickedModelId ?? ""}`} name="modelId" label="Model" state={state}
              defaultValue={pickedModelId ?? (asset?.brand_id === brandId ? (asset?.model_id ?? "") : "")}
              disabled={!brandId}
              options={[{ value: "", label: brandId ? "— None —" : "— Choose a brand first —" },
                ...brandModels.map((m) => ({ value: m.value, label: m.label }))]} />
            {brandId && (
              <QuickAdd label="model" placeholder="e.g. ThinkPad T14 Gen 5" onAdd={async (name) => {
                const result = await quickAddModel(brandId, name);
                if (result.error || !result.id) return result.error ?? "Could not add the model.";
                const id = result.id;
                setAddedModels((list) => [...list, { value: id, label: result.name ?? name, brandId }]);
                setPickedModelId(id);
              }} />
            )}
          </div>
          <TextField name="serialNumber" label="Serial number" state={state} defaultValue={asset?.serial_number ?? ""}
            placeholder={hints.serial} />
          <TextField name="oldTag" label="Old / company tag (optional)" state={state} defaultValue={asset?.old_tag ?? ""}
            placeholder="e.g. ISB/FA/CP/2026/004-1" hint="Your own or previous tag. Searchable; may repeat." />
          </div>,
        },
        {
          title: "Where & who",
          description: t("Its status, where it is kept and who uses it. All optional except the status."),
          fields: ["status", "departmentId", "locationId", "assignHolder", "assignedAt", "requestable"],
          content: <div className="grid gap-5">
            <div className="grid items-start gap-4 sm:grid-cols-2">
          {statusEditable ? (
            <SelectField name="status" label="Status" state={state} defaultValue={asset?.status ?? "available"}
              options={choices.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
              hint={hasHolder
                ? "Damaged / Lost keep the holder. To take it back, use Relocate."
                : "“In use” is set by Relocate, “Disposed” by the disposal workflow."} />
          ) : (
            <div className="grid gap-2">
              <Label>Status</Label>
              <p className="flex h-9 items-center text-sm">{STATUS_LABELS[asset!.status]} (changed by its workflow)</p>
            </div>
          )}

          <SelectField name="departmentId" label="Department" state={state} defaultValue={asset?.department_id ?? ""}
            options={[{ value: "", label: "— None —" }, ...departments]} />
          <SelectField name="locationId" label="Location" state={state} defaultValue={asset?.location_id ?? ""}
            options={[{ value: "", label: "— None —" }, ...locations]} />
            </div>
            {!asset && (employees.length > 0 || departments.length > 0) && (
              <div className="grid gap-4 rounded-lg border border-dashed p-4 sm:grid-cols-2">
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  {t("Hand the asset to a person or a whole department (shared, e.g. a printer) straight away (optional). Later moves are done with Relocate.")}
                </p>
            <HolderSelect name="assignHolder" label="Held by" state={state} defaultValue=""
              departments={departments} employees={employees} nobodyLabel="— Nobody (spare, in store) —" />
            <TextField name="assignedAt" label="Assigned date" type="date" state={state}
              defaultValue={new Date().toISOString().slice(0, 10)} hint="Can be in the past for older hand-outs." />
              </div>
            )}
            <div className="rounded-lg bg-muted/50 p-4">
          <CheckboxField name="requestable" label="Open for asset requests" state={state}
            defaultChecked={asset?.requestable ?? false}
            hint="When ticked, the asset is listed on the Asset requests page while it is Available. It stays ticked when handed out, so it is offered again when it comes back." />
            </div>
          </div>,
        },
        {
          title: "Purchase & details",
          description: categoryFields.length > 0
            ? t("Purchase, warranty and the extra fields of {category}. All optional.", { category: categoryName ?? "" })
            : t("Purchase and warranty. All optional: fill in what you know."),
          fields: ["purchaseDate", "purchaseCost", "supplier", "warrantyExpiry", ...customNames],
          content: <div className="grid gap-5">
            <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextField name="purchaseDate" label="Purchase date" type="date" state={state}
            defaultValue={asset?.purchase_date ?? ""} />
          <MoneyField name="purchaseCost" label="Purchase cost" currency={currency}
            state={state} defaultValue={asset?.purchase_cost} />
          <TextField name="supplier" label="Supplier" state={state} defaultValue={asset?.supplier ?? ""}
            placeholder={hints.supplier} />
          <TextField name="warrantyExpiry" label="Warranty expiry" type="date" state={state}
            defaultValue={asset?.warranty_expiry ?? ""} />
            </div>
            {categoryFields.length > 0 && (
              <div className="grid gap-4 border-t pt-5 sm:grid-cols-2">
                <p className="text-sm font-medium sm:col-span-2">{t("Details for {category}", { category: categoryName ?? "" })}</p>
            {categoryFields.map((f) => {
              const name = `cf_${f.field_key}`;
              const current = saved[f.field_key];
              // key includes the category, so switching category starts with fresh inputs.
              const key = `${categoryId}-${f.id}`;
              const label = f.is_required ? `${f.label} *` : f.label;
              switch (f.field_type) {
                case "boolean":
                  return <div key={key} className="flex items-end pb-2">
                    <CheckboxField name={name} label={f.label} state={state} defaultChecked={current === true} />
                  </div>;
                case "select": {
                  const choices = Array.isArray(f.options) ? f.options.map(String) : [];
                  return <SelectField key={key} name={name} label={label} state={state}
                    defaultValue={typeof current === "string" ? current : ""}
                    options={[{ value: "", label: "— Choose —" }, ...choices.map((c) => ({ value: c, label: c }))]} />;
                }
                default:
                  return <TextField key={key} name={name} label={label} state={state}
                    type={f.field_type === "number" ? "number" : f.field_type === "date" ? "date" : "text"}
                    step={f.field_type === "number" ? "any" : undefined}
                    defaultValue={current === undefined || typeof current === "object" ? "" : String(current)} />;
              }
            })}
              </div>
            )}
          </div>,
        },
        {
          title: "Photo & notes",
          description: t("Optional. A photo helps people recognise the asset."),
          fields: ["photo", "removePhoto", "notes"],
          content: <div className="grid gap-4">
          {photoUrl && (
            <div className="flex items-end gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- signed URL that expires; no image optimizer needed */}
              <img src={photoUrl} alt="Current photo" className="size-24 rounded-md border object-cover" />
              <CheckboxField name="removePhoto" label="Remove this photo" state={state} />
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="f-photo">{photoUrl ? "Replace photo" : "Photo"}</Label>
            <input id="f-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"
              className="text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-transparent file:px-3 file:py-1.5 file:text-sm" />
            <p className="text-xs text-muted-foreground">JPG, PNG or WebP, up to 4 MB.</p>
            <FieldError state={state} name="photo" />
          </div>
          <TextAreaField name="notes" label="Notes" state={state} defaultValue={asset?.notes ?? ""} rows={3} />
          </div>,
        },
      ]}
    />
  );
}
