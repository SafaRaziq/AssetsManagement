"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { PasswordInput } from "@/components/forms/password-input";
import { useT } from "@/components/i18n/language-provider";
import { Label } from "@/components/ui/label";
import { PASSWORD_MAX, PASSWORD_RULES, passwordScore, strengthLabel } from "@/lib/password-rules";
import { cn } from "@/lib/utils";

/**
 * A box for choosing a NEW password, with "password guidance":
 *   - a strength bar with 4 pieces (one per rule met) and Weak / Fair / Good / Strong
 *   - the 4 rules as a checklist that ticks itself while you type
 * The rules come from lib/password-rules.ts; the server checks the same list.
 *
 * `optional`: an empty box is allowed (e.g. "leave empty to keep the password");
 * the guidance then appears only once something is typed.
 */
type Props = {
  id: string;
  name: string;
  label: string;
  serverError?: string;
  optional?: boolean;
  /** Shown under the label when the box is optional, e.g. "Leave empty to keep it". */
  hint?: string;
};

// Colour of the filled pieces of the bar, by score 1-4.
const BAR_COLOURS = ["bg-destructive", "bg-destructive", "bg-orange-500", "bg-amber-500", "bg-emerald-600"];
const TEXT_COLOURS = ["text-destructive", "text-destructive", "text-orange-600", "text-amber-600", "text-emerald-700 dark:text-emerald-400"];

export function NewPasswordField({ id, name, label, serverError, optional, hint }: Props) {
  const t = useT();
  const [value, setValue] = useState("");
  const [edited, setEdited] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const score = passwordScore(value);
  const allMet = score === PASSWORD_RULES.length;
  const empty = value === "";
  const problem = empty
    ? optional ? null : "Choose a password"
    : !allMet ? "Your password does not meet all the rules yet" : null;

  // Let the browser know (checkLiveForm in live-field.tsx stops the submit).
  useEffect(() => { inputRef.current?.setCustomValidity(problem ? t(problem) : ""); }, [problem, t]);

  const showGuide = !(optional && empty);

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{t(label)}</Label>
      {hint && <p className="-mt-1 text-xs text-muted-foreground">{t(hint)}</p>}
      <PasswordInput
        ref={inputRef}
        id={id}
        name={name}
        autoComplete="new-password"
        maxLength={PASSWORD_MAX}
        value={value}
        onChange={(e) => { setValue(e.target.value); setEdited(true); }}
        aria-invalid={!edited && serverError ? true : undefined}
        aria-describedby={`${id}-rules`}
      />

      {showGuide && (
        <>
          {/* Strength bar: 4 pieces, filled up to the score. */}
          <div className="flex items-center gap-3" aria-hidden={empty}>
            <div className="grid flex-1 grid-cols-4 gap-1.5">
              {PASSWORD_RULES.map((_, i) => (
                <span key={i} className={cn("h-1.5 rounded-full transition-colors duration-300",
                  i < score ? BAR_COLOURS[score] : "bg-muted")} />
              ))}
            </div>
            <span className={cn("w-14 text-right text-xs font-semibold", empty ? "text-muted-foreground" : TEXT_COLOURS[score])}
              aria-live="polite">
              {empty ? "" : t(strengthLabel(score))}
            </span>
          </div>

          {/* The rules, ticked one by one while typing. */}
          <ul id={`${id}-rules`} className="grid gap-1.5 text-sm">
            {PASSWORD_RULES.map((rule) => {
              const met = rule.test(value);
              return (
                <li key={rule.label} className={cn("flex items-center gap-2", met ? "text-foreground" : "text-muted-foreground")}>
                  <span className={cn("flex size-4.5 shrink-0 items-center justify-center rounded-full border transition-colors",
                    met ? "border-emerald-600 bg-emerald-600 text-white" : "border-muted-foreground/50")}>
                    {met && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  {t(rule.label)}
                  <span className="sr-only">{met ? t("done") : t("not yet")}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {!edited && serverError && <p className="text-sm text-destructive">{t(serverError)}</p>}
    </div>
  );
}
