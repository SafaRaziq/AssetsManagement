"use client";

import { Pencil, Plus } from "lucide-react";
import { saveEmployee } from "@/app/(app)/master-data/actions";
import { FormDialog } from "@/components/master-data/form-dialog";
import { CheckboxField, SelectField, TextField } from "@/components/master-data/fields";
import { StaffNoField, type UsedStaffNo } from "@/components/master-data/staff-no-field";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";

type Option = { value: string; label: string };
type Employee = {
  id: string;
  full_name: string;
  staff_no: string | null;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  department_id: string | null;
  location_id: string | null;
  user_id: string | null;
  is_active: boolean;
};

type Props = {
  employee?: Employee;
  departments: Option[];
  locations: Option[];
  /** Organization members (login accounts) that can be linked. */
  logins: Option[];
  /** Staff numbers already given (for the searchable list under "Staff no."). */
  usedStaffNos: UsedStaffNo[];
};

/** "Add employee" (no `employee`) or "Edit" (with `employee`). */
export function EmployeeDialog({ employee, departments, locations, logins, usedStaffNos }: Props) {
  const t = useT();
  // When editing, the person's own number is not "taken".
  const used = usedStaffNos.filter((u) => u.staffNo !== employee?.staff_no);
  return (
    <FormDialog
      title={employee ? "Edit employee" : "Add employee"}
      description="People who can hold assets. They don't need a login."
      trigger={employee
        ? <Button size="sm" variant="outline"><Pencil /> {t("Edit")}</Button>
        : <Button><Plus /> {t("Add employee")}</Button>}
      action={saveEmployee}
      submitLabel={employee ? "Save changes" : "Add employee"}
    >
      {(state) => (
        <>
          <input type="hidden" name="id" value={employee?.id ?? ""} />
          <TextField name="fullName" label="Full name" state={state} required defaultValue={employee?.full_name} />
          <div className="grid gap-4 sm:grid-cols-2">
            <StaffNoField state={state} defaultValue={employee?.staff_no ?? ""} used={used} />
            <TextField name="jobTitle" label="Job title" state={state} defaultValue={employee?.job_title ?? ""}
              placeholder="e.g. Supervisor Operation" />
            <TextField name="email" label="E-mail (optional)" type="email" state={state} defaultValue={employee?.email ?? ""} />
            <TextField name="phone" label="Phone (optional)" state={state} defaultValue={employee?.phone ?? ""} />
            <SelectField name="departmentId" label="Department" state={state} defaultValue={employee?.department_id ?? ""}
              options={[{ value: "", label: "— None —" }, ...departments]} />
            <SelectField name="locationId" label="Location" state={state} defaultValue={employee?.location_id ?? ""}
              options={[{ value: "", label: "— None —" }, ...locations]} />
          </div>
          <SelectField name="userId" label="Login account (optional)" state={state} defaultValue={employee?.user_id ?? ""}
            options={[{ value: "", label: "— No login —" }, ...logins]}
            hint="Link a login so this person sees their own assets under “My assets”." />
          <CheckboxField name="isActive" label="Active" state={state} defaultChecked={employee?.is_active ?? true}
            hint="Inactive employees (e.g. who left) are kept for history but can't receive assets." />
        </>
      )}
    </FormDialog>
  );
}
