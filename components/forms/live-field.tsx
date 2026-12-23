"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useT } from "@/components/i18n/language-provider";
import { PasswordInput } from "@/components/forms/password-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * An input that checks itself while you type ("real-time feedback"):
 *   - wrong  -> red border, red (!) icon and the reason under it
 *   - right  -> green border, green tick and "Looks good!"
 *
 * To avoid shouting at people, nothing is shown until they leave the box once
 * (or press the submit button). After that it updates on every key press.
 *
 * `check(value)` returns the problem as text, or null when the value is fine.
 * The same text is handed to the browser (setCustomValidity), so the form's
 * `checkLiveForm()` below can stop the submit and show every problem at once.
 * The server still checks everything again (Zod): this is only for comfort.
 */
type Props = Omit<React.ComponentProps<"input">, "name" | "id"> & {
  id: string;
  name: string;
  label: string;
  check: (value: string) => string | null;
  /** Error sent back by the Server Action (shown until the value is changed). */
  serverError?: string;
  /** Text shown when the value is fine; empty = show only the green tick. */
  okText?: string;
  /** Show a password box (dots + eye button) instead of a normal input; no tick icon then. */
  password?: boolean;
};

export function LiveField({ id, name, label, check, serverError, okText = "Looks good!", password, defaultValue, ...props }: Props) {
  const t = useT();
  const [value, setValue] = useState(String(defaultValue ?? ""));
  const [touched, setTouched] = useState(false); // left the box once / pressed submit
  const [edited, setEdited] = useState(false);   // changed since the server answered

  const problem = check(value);
  const inputRef = useRef<HTMLInputElement>(null);
  // Tell the browser whether the value is valid (used by checkLiveForm on submit).
  useEffect(() => { inputRef.current?.setCustomValidity(problem ? t(problem) : ""); }, [problem, t]);
  const shownError = !edited && serverError ? serverError : touched ? problem : null;
  const ok = touched && !problem && !shownError;
  const Box = password ? PasswordInput : Input;

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{t(label)}</Label>
      <div className="relative">
        <Box
          {...props}
          id={id}
          name={name}
          value={value}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={`${id}-feedback`}
          ref={inputRef}
          onChange={(e) => { setValue(e.target.value); setEdited(true); }}
          onBlur={() => { if (value !== "") setTouched(true); }}
          onInvalid={() => setTouched(true)} // fired by checkLiveForm() on submit
          className={cn("pr-10", ok && "border-emerald-600 focus-visible:border-emerald-600 focus-visible:ring-emerald-600/20")}
        />
        {!password && (shownError || ok) && (
          <span className="pointer-events-none absolute inset-y-0 right-0 flex w-10 items-center justify-center" aria-hidden>
            {shownError
              ? <AlertCircle className="size-5 fill-destructive text-white dark:text-background" />
              : <CheckCircle2 className="size-5 fill-emerald-600 text-white dark:text-background" />}
          </span>
        )}
      </div>
      {/* aria-live: screen readers read the message when it changes. */}
      <p id={`${id}-feedback`} aria-live="polite" className={cn("min-h-0 text-sm", shownError ? "text-destructive" : "text-emerald-700 dark:text-emerald-400")}>
        {shownError ? t(shownError) : ok && okText ? t(okText) : null}
      </p>
    </div>
  );
}

/**
 * Put this on the form's onSubmit (the form needs `noValidate`). When a field
 * is wrong it stops the submit, lets every field show its message, and puts
 * the cursor in the first wrong field.
 */
export function checkLiveForm(e: React.FormEvent<HTMLFormElement>) {
  const form = e.currentTarget;
  if (form.checkValidity()) return; // all fine: the Server Action runs
  e.preventDefault();
  form.querySelector<HTMLInputElement>(":invalid")?.focus();
}

/* ---- The checks used on the log-in and sign-up pages ---- */

/** A simple shape check: something@something.something (the server does the real check). */
export function checkEmail(value: string): string | null {
  if (value.trim() === "") return "Enter your e-mail address";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())) return "Enter a valid e-mail address";
  return null;
}

export function checkFullName(value: string): string | null {
  if (value.trim().length < 2) return "Enter your full name";
  if (value.trim().length > 100) return "Maximum 100 characters";
  return null;
}
