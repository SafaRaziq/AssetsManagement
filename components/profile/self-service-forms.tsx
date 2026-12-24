"use client";

import { useActionState } from "react";
import { IdCard, ShieldQuestion } from "lucide-react";
import { registerMyEmployee, requestRole } from "@/app/(app)/settings/profile/actions";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { SelectField, TextAreaField, TextField } from "@/components/master-data/fields";
import { useT } from "@/components/i18n/language-provider";
import { ROLE_LABELS } from "@/lib/permissions";
import type { OrgRole } from "@/lib/types";

type Option = { value: string; label: string };

/**
 * "Request a different role" on My profile. `roles` = the roles this person may
 * ask for (any role except their current one). An Administrator decides
 * on Users & members; the answer arrives as a notification.
 */
export function RoleRequestForm({ roles }: { roles: OrgRole[] }) {
  const t = useT();
  const [state, action] = useActionState(requestRole, undefined);
  const options = roles.map((r) => ({ value: r, label: ROLE_LABELS[r] }));

  return (
    <form action={action} className="grid max-w-md gap-4">
      <FormMessage state={state} />
      <SelectField name="role" label="Role I need" state={state} options={options} defaultValue={roles[0]}
        hint="An Administrator decides. You get a notification with the answer." />
      <TextAreaField name="reason" label="Why? (optional)" state={state} maxLength={500} rows={3}
        placeholder="e.g. I now look after the laptops of the Finance team." />
      <SubmitButton className="w-fit" pendingText="Sending…"><ShieldQuestion /> {t("Send request")}</SubmitButton>
    </form>
  );
}

/**
 * "Register my staff record" on My profile, for a login that has no staff
 * (employee) record yet. The record is linked to the login and appears under
 * Master data → Employees; the login e-mail is copied into it.
 */
export function RegisterEmployeeForm({ fullName, departments, locations }: {
  fullName: string;
  departments: Option[];
  locations: Option[];
}) {
  const t = useT();
  const [state, action] = useActionState(registerMyEmployee, undefined);
  // An empty first option: the person must really choose (the form refuses "").
  const choose = { value: "", label: "Choose…" };

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><FormMessage state={state} /></div>
      <TextField name="fullName" label="Full name" state={state} required maxLength={200} defaultValue={fullName} />
      <TextField name="jobTitle" label="Job title" state={state} required maxLength={100}
        placeholder="e.g. Account Executive" />
      <SelectField name="departmentId" label="Department" state={state} required defaultValue=""
        options={[choose, ...departments]} />
      <SelectField name="locationId" label="Location" state={state} required defaultValue=""
        options={[choose, ...locations]} />
      <TextField name="phone" label="Phone (optional)" state={state} maxLength={50} type="tel"
        placeholder="e.g. 012-345 6789" />
      <div className="sm:col-span-2">
        <SubmitButton className="w-fit" pendingText="Saving…"><IdCard /> {t("Register me as staff")}</SubmitButton>
      </div>
    </form>
  );
}
