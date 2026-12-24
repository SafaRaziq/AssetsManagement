"use client";

import { FieldError } from "@/components/forms/form-message";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/form";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/language-provider";

/**
 * Small building blocks for the master-data forms: a label, the input and the
 * error message under it. `state` is the last result of the Server Action;
 * after an error, the value the user typed is shown again.
 *
 * The inputs are "uncontrolled" (defaultValue, not value): after each submit
 * React resets the form and refills it from defaultValue.
 */

type Base = { name: string; label: string; state: FormState; hint?: string; className?: string };

/** The label of a field; a required field gets a small red star, so people see what they must fill in. */
function FieldLabel({ htmlFor, text, required }: { htmlFor: string; text: string; required?: boolean }) {
  const t = useT();
  return (
    <Label htmlFor={htmlFor}>
      {t(text)}
      {required && <span className="text-destructive" title={t("Required")} aria-hidden>*</span>}
    </Label>
  );
}

export const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30";

export function TextField({
  name, label, state, hint, className, defaultValue, ...props
}: Base & Omit<React.ComponentProps<"input">, "name">) {
  const t = useT(); // translates the label and hint when Malay is chosen
  return (
    <div className={cn("grid gap-2", className)}>
      <FieldLabel htmlFor={`f-${name}`} text={label} required={Boolean(props.required)} />
      <Input id={`f-${name}`} name={name} defaultValue={state?.values?.[name] ?? defaultValue} {...props}
        placeholder={props.placeholder ? t(props.placeholder) : undefined} />
      {hint && <p className="text-xs text-muted-foreground">{t(hint)}</p>}
      <FieldError state={state} name={name} />
    </div>
  );
}

export function TextAreaField({
  name, label, state, hint, className, defaultValue, ...props
}: Base & Omit<React.ComponentProps<"textarea">, "name">) {
  const t = useT();
  return (
    <div className={cn("grid gap-2", className)}>
      <FieldLabel htmlFor={`f-${name}`} text={label} required={Boolean(props.required)} />
      <textarea
        id={`f-${name}`}
        name={name}
        defaultValue={state?.values?.[name] ?? defaultValue}
        className="min-h-20 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs dark:bg-input/30"
        {...props}
        placeholder={props.placeholder ? t(props.placeholder) : undefined}
      />
      {hint && <p className="text-xs text-muted-foreground">{t(hint)}</p>}
      <FieldError state={state} name={name} />
    </div>
  );
}

export function SelectField({
  name, label, state, hint, className, defaultValue, options, ...props
}: Base & Omit<React.ComponentProps<"select">, "name"> & { options: { value: string; label: string }[] }) {
  const t = useT();
  return (
    <div className={cn("grid gap-2", className)}>
      <FieldLabel htmlFor={`f-${name}`} text={label} required={Boolean(props.required)} />
      <select
        // React resets a form after each submit, but a <select> goes back to the
        // option it had when it was FIRST shown, not to the new defaultValue.
        // Changing the key re-creates the select with the right option selected.
        key={String(state?.values?.[name] ?? defaultValue)}
        id={`f-${name}`}
        name={name}
        defaultValue={state?.values?.[name] ?? defaultValue}
        className={selectClass}
        {...props}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
      </select>
      {hint && <p className="text-xs text-muted-foreground">{t(hint)}</p>}
      <FieldError state={state} name={name} />
    </div>
  );
}

/** A checkbox. After an error we use what was sent ("on" or missing). */
export function CheckboxField({
  name, label, state, hint, defaultChecked,
}: Base & { defaultChecked?: boolean }) {
  const t = useT();
  const checked = state?.values ? state.values[name] === "on" : defaultChecked;
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={checked} className="mt-0.5 size-4 accent-primary" />
      <span>
        <span className="font-medium">{t(label)}</span>
        {hint && <span className="block text-xs text-muted-foreground">{t(hint)}</span>}
      </span>
    </label>
  );
}
