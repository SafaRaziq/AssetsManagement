"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { saveCustomField } from "@/app/(app)/master-data/actions";
import { FormDialog } from "@/components/master-data/form-dialog";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/master-data/fields";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/form";
import { FIELD_TYPE_LABELS, FIELD_TYPES, toFieldKey } from "@/lib/validations/master-data";

type Field = {
  id: string;
  field_key: string;
  label: string;
  field_type: (typeof FIELD_TYPES)[number];
  options: unknown;
  is_required: boolean;
  sort_order: number;
  is_active: boolean;
};

/** "Add field" button (no `field`) or "Edit" button (with `field`) for one category. */
export function CustomFieldDialog({ categoryId, field, nextSortOrder = 0 }: {
  categoryId: string;
  field?: Field;
  nextSortOrder?: number;
}) {
  const t = useT();
  const editing = Boolean(field);

  return (
    <FormDialog
      title={editing ? "Edit field" : "Add custom field"}
      description={editing
        ? "The type and key can't be changed, because assets may already store values under this key."
        : "Extra information every asset of this category can have."}
      trigger={editing
        ? <Button size="sm" variant="outline"><Pencil /> {t("Edit")}</Button>
        : <Button><Plus /> {t("Add field")}</Button>}
      action={saveCustomField}
      submitLabel={editing ? "Save changes" : "Add field"}
    >
      {(state) => <FieldInputs state={state} categoryId={categoryId} field={field} nextSortOrder={nextSortOrder} />}
    </FormDialog>
  );
}

function FieldInputs({ state, categoryId, field, nextSortOrder }: {
  state: FormState; categoryId: string; field?: Field; nextSortOrder: number;
}) {
  // Copies of the label and type in React state, ONLY to update the key preview
  // and show/hide the "choices" box while typing. The inputs themselves stay
  // uncontrolled (defaultValue): React resets a form after each submit and
  // refills it from defaultValue, which already holds what the user sent.
  const [label, setLabel] = useState(state?.values?.label ?? field?.label ?? "");
  const [type, setType] = useState(state?.values?.fieldType ?? field?.field_type ?? "text");
  const t = useT();
  const currentOptions = Array.isArray(field?.options) ? (field.options as string[]).join("\n") : "";

  return (
    <>
      <input type="hidden" name="id" value={field?.id ?? ""} />
      <input type="hidden" name="categoryId" value={categoryId} />
      <TextField name="label" label="Label" state={state} required defaultValue={field?.label ?? ""}
        onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Plate number"
        hint={t("Stored as: {key}", { key: field?.field_key ?? (toFieldKey(label) || "…") })} />
      {field ? (
        <>
          {/* Disabled inputs are not sent; the type is only shown here. */}
          <input type="hidden" name="fieldType" value={field.field_type} />
          <SelectField name="fieldTypeDisplay" label="Type" state={undefined} disabled
            defaultValue={field.field_type}
            options={FIELD_TYPES.map((ft) => ({ value: ft, label: FIELD_TYPE_LABELS[ft] }))} />
        </>
      ) : (
        <SelectField name="fieldType" label="Type" state={state} defaultValue="text"
          onChange={(e) => setType(e.target.value as Field["field_type"])}
          options={FIELD_TYPES.map((ft) => ({ value: ft, label: FIELD_TYPE_LABELS[ft] }))} />
      )}
      {type === "select" && (
        <TextAreaField name="options" label="Choices (one per line)" state={state} rows={4}
          defaultValue={currentOptions} placeholder={"Windows\nmacOS\nLinux"} />
      )}
      <TextField name="sortOrder" label="Order" state={state} type="number" min={0} max={9999}
        defaultValue={String(field?.sort_order ?? nextSortOrder)} hint="Fields are shown from low to high." />
      <CheckboxField name="isRequired" label="Required" state={state} defaultChecked={field?.is_required ?? false}
        hint="An asset of this category can't be saved without this value." />
      <CheckboxField name="isActive" label="Active" state={state} defaultChecked={field?.is_active ?? true}
        hint="Inactive fields are hidden on asset forms; stored values are kept." />
    </>
  );
}
