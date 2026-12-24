"use client";

import { Pencil, Plus } from "lucide-react";
import { saveCategory } from "@/app/(app)/master-data/actions";
import { FormDialog } from "@/components/master-data/form-dialog";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/master-data/fields";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { SECTIONS, type AssetSection } from "@/lib/assets";

type Category = {
  id: string;
  name: string;
  section: AssetSection;
  code: string | null;
  description: string | null;
  useful_life_months: number | null;
  min_available: number | null;
  is_active: boolean;
};

/**
 * "Add category" button (no `category`) or "Edit" button (with `category`).
 * `defaultSection` + `small` = the little "Add" button in one asset group's card:
 * the new category starts in that group.
 */
export function CategoryDialog({ category, defaultSection, small }: {
  category?: Category;
  defaultSection?: AssetSection;
  small?: boolean;
}) {
  const t = useT();
  const editing = Boolean(category);

  return (
    <FormDialog
      title={editing ? "Edit category" : "Add category"}
      trigger={editing
        ? <Button size="sm" variant="outline"><Pencil /> {t("Edit")}</Button>
        : small
          ? <Button size="sm" variant="ghost"><Plus /> {t("Add")}</Button>
          : <Button><Plus /> {t("Add category")}</Button>}
      action={saveCategory}
      submitLabel={editing ? "Save changes" : "Add category"}
    >
      {(state) => (
        <>
          <input type="hidden" name="id" value={category?.id ?? ""} />
          <TextField name="name" label="Name" state={state} required defaultValue={category?.name}
            placeholder="e.g. Laptop, Vehicle, Furniture" />
          <SelectField name="section" label="Asset group" state={state} defaultValue={category?.section ?? defaultSection ?? "it"}
            options={SECTIONS.map((s) => ({ value: s.value, label: s.label /* translated by SelectField */ }))}
            hint="The menu list this category's assets appear in." />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="code" label="Code (optional)" state={state} defaultValue={category?.code ?? ""}
              placeholder="e.g. LAP" maxLength={20} />
            <TextField name="usefulLifeMonths" label="Useful life in months (optional)" state={state}
              type="number" min={6} max={1200} defaultValue={category?.useful_life_months?.toString() ?? ""}
              hint="In MONTHS, for the book value in Reports: 48 = 4 years, 60 = 5 years, 120 = 10 years." />
          </div>
          <TextField name="minAvailable" label="Minimum available (optional)" state={state}
            type="number" min={0} max={100000} defaultValue={category?.min_available?.toString() ?? ""}
            placeholder="e.g. 5"
            hint="Low stock alert: the dashboard warns when fewer assets of this category are Available. Empty = no alert." />
          <TextAreaField name="description" label="Description (optional)" state={state}
            defaultValue={category?.description ?? ""} rows={2} />
          <CheckboxField name="isActive" label="Active" state={state} defaultChecked={category?.is_active ?? true}
            hint="Inactive categories are kept for history but can't be chosen for new assets." />
        </>
      )}
    </FormDialog>
  );
}
