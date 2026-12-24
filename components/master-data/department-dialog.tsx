"use client";

import { Pencil, Plus } from "lucide-react";
import { saveDepartment } from "@/app/(app)/master-data/actions";
import { FormDialog } from "@/components/master-data/form-dialog";
import { CheckboxField, SelectField, TextField } from "@/components/master-data/fields";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";

type Department = { id: string; name: string; code: string | null; head_user_id: string | null; is_active: boolean };
type Member = { userId: string; name: string };

/** "Add department" button (no `department`) or "Edit" button (with `department`). */
export function DepartmentDialog({ department, members }: { department?: Department; members: Member[] }) {
  const t = useT();
  const editing = Boolean(department);

  return (
    <FormDialog
      title={editing ? "Edit department" : "Add department"}
      trigger={editing
        ? <Button size="sm" variant="outline"><Pencil /> {t("Edit")}</Button>
        : <Button><Plus /> {t("Add department")}</Button>}
      action={saveDepartment}
      submitLabel={editing ? "Save changes" : "Add department"}
    >
      {(state) => (
        <>
          <input type="hidden" name="id" value={department?.id ?? ""} />
          <TextField name="name" label="Name" state={state} required defaultValue={department?.name}
            placeholder="e.g. Finance" />
          <TextField name="code" label="Code (optional)" state={state} defaultValue={department?.code ?? ""}
            placeholder="e.g. FIN" maxLength={20} />
          <SelectField
            name="headUserId"
            label="Head of department (optional)"
            state={state}
            defaultValue={department?.head_user_id ?? ""}
            options={[{ value: "", label: "— None —" }, ...members.map((m) => ({ value: m.userId, label: m.name }))]}
          />
          <CheckboxField name="isActive" label="Active" state={state} defaultChecked={department?.is_active ?? true}
            hint="Inactive departments are kept for history but can't be chosen for new assets." />
        </>
      )}
    </FormDialog>
  );
}
