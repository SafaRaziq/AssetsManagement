"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveAsset } from "@/app/(app)/assets/actions";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { CheckboxField, SelectField, TextAreaField, TextField, selectClass } from "@/components/master-data/fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { EDITABLE_STATUSES, STATUS_LABELS, type AssetStatus } from "@/lib/assets";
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
    | "purchase_date" | "purchase_cost" | "supplier" | "warranty_expiry" | "notes" | "custom_fields"
  >;
  categories: Option[];
  departments: Option[];
  locations: Option[];
  /** Active custom field definitions of ALL categories; the form shows those of the chosen one. */
  fields: FieldDefinition[];
  currency: string;
  /** Signed URL of the current photo, if any. */
  photoUrl?: string | null;
};

/**
 * Create / edit form for an asset. Standard fields are always shown; the
 * "Details for <category>" card changes when another category is chosen, because
 * every category has its own custom fields (defined in Master data → Categories).
 */
export function AssetForm({ asset, categories, departments, locations, fields, currency, photoUrl }: Props) {
  const [state, formAction] = useActionState(saveAsset, undefined);
  // The chosen category is kept in React state so the custom fields can follow it.
  const [categoryId, setCategoryId] = useState(asset?.category_id ?? "");

  const saved = (asset?.custom_fields ?? {}) as Record<string, Json>;
  const categoryFields = fields.filter((f) => f.category_id === categoryId);
  const categoryName = categories.find((c) => c.value === categoryId)?.label;
  // "In use" and "Disposed" are set by their workflows, not by this form.
  const statusEditable = !asset || (EDITABLE_STATUSES as readonly AssetStatus[]).includes(asset.status);

  return (
    <form action={formAction} className="grid gap-6">
      <input type="hidden" name="id" value={asset?.id ?? ""} />
      <FormMessage state={state} />

      <Card>
        <CardHeader>
          <CardTitle>General</CardTitle>
          <CardDescription>
            {asset ? <>Asset tag <span className="font-mono">{asset.asset_tag}</span> (fixed).</>
              : "The asset tag (e.g. AST-00001) is created automatically when you save."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <TextField name="name" label="Name" state={state} required defaultValue={asset?.name}
            placeholder="e.g. Dell Latitude 5440" className="sm:col-span-2" />

          <div className="grid gap-2">
            <Label htmlFor="f-categoryId">Category</Label>
            {/* Uncontrolled + key (same fix as components/master-data/fields.tsx): after a
                failed save React resets the form, and the key makes the select come back
                with the submitted category. onChange only tells React which custom
                fields to show. */}
            <select key={state?.values?.categoryId ?? asset?.category_id ?? ""} id="f-categoryId" name="categoryId"
              required defaultValue={state?.values?.categoryId ?? asset?.category_id ?? ""}
              onChange={(e) => setCategoryId(e.target.value)} className={selectClass}>
              <option value="" disabled>— Choose a category —</option>
              {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <FieldError state={state} name="categoryId" />
          </div>

          {statusEditable ? (
            <SelectField name="status" label="Status" state={state} defaultValue={asset?.status ?? "available"}
              options={EDITABLE_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
              hint="“In use” is set by check-out, “Disposed” by the disposal workflow." />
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
          <TextField name="serialNumber" label="Serial number" state={state} defaultValue={asset?.serial_number ?? ""} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Purchase &amp; warranty</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <TextField name="purchaseDate" label="Purchase date" type="date" state={state}
            defaultValue={asset?.purchase_date ?? ""} />
          <TextField name="purchaseCost" label={`Purchase cost (${currency})`} type="number" step="0.01" min="0"
            state={state} defaultValue={asset?.purchase_cost ?? ""} />
          <TextField name="supplier" label="Supplier" state={state} defaultValue={asset?.supplier ?? ""} />
          <TextField name="warrantyExpiry" label="Warranty expiry" type="date" state={state}
            defaultValue={asset?.warranty_expiry ?? ""} />
        </CardContent>
      </Card>

      {categoryFields.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Details for {categoryName}</CardTitle>
            <CardDescription>Extra fields of this category.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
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
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Photo &amp; notes</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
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
            <p className="text-xs text-muted-foreground">JPG, PNG or WebP, up to 5 MB.</p>
            <FieldError state={state} name="photo" />
          </div>
          <TextAreaField name="notes" label="Notes" state={state} defaultValue={asset?.notes ?? ""} rows={3} />
        </CardContent>
      </Card>

      <div className="flex gap-2">
        <SubmitButton pendingText="Saving…">{asset ? "Save changes" : "Create asset"}</SubmitButton>
        <Button variant="outline" asChild>
          <Link href={asset ? `/assets/${asset.id}` : "/assets"}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
