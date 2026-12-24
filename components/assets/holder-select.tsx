"use client";

import { FieldError } from "@/components/forms/form-message";
import { useT } from "@/components/i18n/language-provider";
import { selectClass } from "@/components/master-data/fields";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/form";

type Option = { value: string; label: string };

/**
 * "Held by": ONE drop-down for who holds an asset.
 *   — Nobody (spare) —      -> Available, e.g. a laptop in the IT Store
 *   Departments             -> a shared asset (printer, Wi-Fi, TV): In use, "(shared)"
 *   People                  -> a personal asset (laptop): In use
 * The value sent is "", "dept:<id>" or "emp:<id>"; lib/validations/asset.ts
 * (holderField) turns it back into a department id or an employee id.
 */
export function HolderSelect({ name, label, state, defaultValue, departments, employees, nobodyLabel, hint }: {
  name: string;
  label: string;
  state: FormState;
  /** "", "dept:<id>" or "emp:<id>" (use holderValue() to build it). */
  defaultValue: string;
  departments: Option[];
  employees: Option[];
  nobodyLabel: string;
  hint?: string;
}) {
  const t = useT();
  const value = state?.values?.[name] ?? defaultValue;
  return (
    <div className="grid gap-2">
      <Label htmlFor={`f-${name}`}>{t(label)}</Label>
      {/* key: see SelectField in components/master-data/fields.tsx (React form reset). */}
      <select key={value} id={`f-${name}`} name={name} defaultValue={value} className={selectClass}>
        <option value="">{t(nobodyLabel)}</option>
        <optgroup label={t("Departments (shared)")}>
          {departments.map((d) => <option key={d.value} value={`dept:${d.value}`}>{d.label}</option>)}
        </optgroup>
        <optgroup label={t("People")}>
          {employees.map((e) => <option key={e.value} value={`emp:${e.value}`}>{e.label}</option>)}
        </optgroup>
      </select>
      {hint && <p className="text-xs text-muted-foreground">{t(hint)}</p>}
      <FieldError state={state} name={name} />
    </div>
  );
}

/** The drop-down value for an asset's current holder: "emp:<id>", "dept:<id>" or "". */
export function holderValue(employeeId: string | null | undefined, departmentId: string | null | undefined): string {
  if (employeeId) return `emp:${employeeId}`;
  if (departmentId) return `dept:${departmentId}`;
  return "";
}
