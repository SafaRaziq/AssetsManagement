"use client";

import { Pencil, Plus } from "lucide-react";
import { saveCategory } from "@/app/(app)/master-data/actions";
import { FormDialog } from "@/components/master-data/form-dialog";
import { CheckboxField, TextAreaField, TextField } from "@/components/master-data/fields";
import { Button } from "@/components/ui/button";

type Category = {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  useful_life_months: number | null;
  is_active: boolean;
};

/** "Add category" button (no `category`) or "Edit" button (with `category`). */
export function CategoryDialog({ category }: { category?: Category }) {
  const editing = Boolean(category);

  return (
    <FormDialog
      title={editing ? "Edit category" : "Add category"}
      trigger={editing
        ? <Button size="sm" variant="outline"><Pencil /> Edit</Button>
        : <Button><Plus /> Add category</Button>}
      action={saveCategory}
      submitLabel={editing ? "Save changes" : "Add category"}
    >
      {(state) => (
        <>
          <input type="hidden" name="id" value={category?.id ?? ""} />
          <TextField name="name" label="Name" state={state} required defaultValue={category?.name}
            placeholder="e.g. Laptop, Vehicle, Furniture" />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="code" label="Code (optional)" state={state} defaultValue={category?.code ?? ""}
              placeholder="e.g. LAP" maxLength={20} />
            <TextField name="usefulLifeMonths" label="Useful life in months (optional)" state={state}
              type="number" min={1} max={1200} defaultValue={category?.useful_life_months?.toString() ?? ""}
              hint="Used later for reports, e.g. 48 = 4 years." />
          </div>
          <TextAreaField name="description" label="Description (optional)" state={state}
            defaultValue={category?.description ?? ""} rows={2} />
          <CheckboxField name="isActive" label="Active" state={state} defaultChecked={category?.is_active ?? true}
            hint="Inactive categories are kept for history but can't be chosen for new assets." />
        </>
      )}
    </FormDialog>
  );
}
