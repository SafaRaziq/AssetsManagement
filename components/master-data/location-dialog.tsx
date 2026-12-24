"use client";

import { Pencil, Plus } from "lucide-react";
import { saveLocation } from "@/app/(app)/master-data/actions";
import { FormDialog } from "@/components/master-data/form-dialog";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/master-data/fields";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { selfAndDescendantIds, type LocationNode } from "@/lib/locations";

type Props = {
  /** The location being edited (omit to add a new one). */
  location?: LocationNode;
  /** All locations, in tree order, for the "Inside" dropdown. */
  all: LocationNode[];
  /** Pre-select a parent (used by the "Add inside" button on a row). */
  defaultParentId?: string;
  triggerLabel?: string;
};

export function LocationDialog({ location, all, defaultParentId, triggerLabel }: Props) {
  const t = useT();
  const editing = Boolean(location);
  // A location can't be put inside itself or inside one of its own children.
  const blocked = location ? selfAndDescendantIds(all, location.id) : new Set<string>();
  const parentOptions = all
    .filter((l) => !blocked.has(l.id))
    .map((l) => ({ value: l.id, label: `${"  ".repeat(l.depth)}${l.name}` }));

  return (
    <FormDialog
      title={editing ? "Edit location" : "Add location"}
      description="Locations can be nested, e.g. Building → Floor → Room."
      trigger={editing
        ? <Button size="sm" variant="outline"><Pencil /> {t("Edit")}</Button>
        : triggerLabel
          ? <Button size="sm" variant="ghost"><Plus /> {t(triggerLabel)}</Button>
          : <Button><Plus /> {t("Add location")}</Button>}
      action={saveLocation}
      submitLabel={editing ? "Save changes" : "Add location"}
    >
      {(state) => (
        <>
          <input type="hidden" name="id" value={location?.id ?? ""} />
          <TextField name="name" label="Name" state={state} required defaultValue={location?.name}
            placeholder="e.g. Head Office, Floor 2, Server Room" />
          <SelectField
            name="parentId"
            label="Inside"
            state={state}
            defaultValue={location?.parent_id ?? defaultParentId ?? ""}
            options={[{ value: "", label: "— Top level (e.g. a building or site) —" }, ...parentOptions]}
          />
          <TextAreaField name="address" label="Address (optional)" state={state}
            defaultValue={location?.address ?? ""} rows={2} />
          <CheckboxField name="isActive" label="Active" state={state} defaultChecked={location?.is_active ?? true}
            hint="Inactive locations are kept for history but can't be chosen for new assets." />
        </>
      )}
    </FormDialog>
  );
}
