"use client";

import { FieldError } from "@/components/forms/form-message";
import { useT } from "@/components/i18n/language-provider";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/form";
import { currencySymbol } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * A price box: the currency ("RM") is shown in front, and thousand commas are
 * added while you type ("1250000" -> "1,250,000"). When you leave the box the
 * cents are filled in ("1,250" -> "1,250.00").
 *
 * The form still sends plain text such as "1,250.00"; the Zod schemas
 * (lib/validations) remove the commas before turning it into a number.
 *
 * The input is "uncontrolled" like the other fields (defaultValue): we only
 * rewrite its text in onChange / onBlur.
 */

type Props = {
  name: string;
  label: string;
  currency: string;
  state: FormState;
  defaultValue?: string | number | null;
  hint?: string;
  placeholder?: string;
  required?: boolean;
  className?: string;
};

/** Keeps only digits and one dot (max 2 decimals) and puts commas in the whole part. */
export function formatMoneyInput(raw: string): string {
  const clean = raw.replace(/[^\d.]/g, "");
  const dot = clean.indexOf(".");
  let whole = dot === -1 ? clean : clean.slice(0, dot);
  const cents = dot === -1 ? null : clean.slice(dot + 1).replace(/\./g, "").slice(0, 2);
  whole = whole.replace(/^0+(?=\d)/, ""); // "007" -> "7"
  if (whole === "" && cents !== null) whole = "0"; // ".5" -> "0.5"
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return cents === null ? withCommas : `${withCommas}.${cents}`;
}

/** "1,250" -> "1,250.00", "3.5" -> "3.50", "" stays "". */
function addCents(text: string): string {
  if (text === "") return "";
  const [whole, cents = ""] = text.split(".");
  return `${whole || "0"}.${cents.padEnd(2, "0")}`;
}

export function MoneyField({ name, label, currency, state, defaultValue, hint, placeholder, required, className }: Props) {
  const t = useT();
  const id = `f-${name}`;
  const symbol = currencySymbol(currency); // "MYR" -> "RM"
  // After an error the server sends back what was typed; otherwise the saved value.
  const start = state?.values?.[name] ?? (defaultValue === null || defaultValue === undefined ? "" : String(defaultValue));
  const startText = start === "" ? "" : addCents(formatMoneyInput(start));

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    // Remember how many digits were before the cursor, so the cursor does not
    // jump to the end when a comma is added or removed.
    const caret = input.selectionStart ?? input.value.length;
    const digitsBefore = input.value.slice(0, caret).replace(/[^\d.]/g, "").length;

    const formatted = formatMoneyInput(input.value);
    if (formatted === input.value) return;
    input.value = formatted;

    // Put the cursor back after the same number of digits.
    let pos = 0;
    let seen = 0;
    while (pos < formatted.length && seen < digitsBefore) {
      if (/[\d.]/.test(formatted[pos])) seen++;
      pos++;
    }
    input.setSelectionRange(pos, pos);
  }

  return (
    <div className={cn("grid gap-2", className)}>
      <Label htmlFor={id}>
        {t(label)}
        {required && <span className="text-destructive" title={t("Required")} aria-hidden>*</span>}
      </Label>
      <div className="relative">
        {/* The currency in front of the number (not part of the value that is sent). */}
        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center border-r border-input bg-muted/60 px-3 text-sm font-medium text-muted-foreground rounded-l-md">
          {symbol}
        </span>
        <input
          id={id}
          name={name}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          required={required}
          defaultValue={startText}
          placeholder={t(placeholder ?? "0.00")}
          onChange={handleChange}
          onBlur={(e) => { e.target.value = addCents(formatMoneyInput(e.target.value)); }}
          style={{ paddingLeft: `${symbol.length * 0.6 + 2.25}rem` }}
          className="h-9 w-full min-w-0 rounded-md border border-input bg-transparent pr-3 py-1 text-base tabular-nums shadow-xs outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
        />
      </div>
      {hint && <p className="text-xs text-muted-foreground">{t(hint)}</p>}
      <FieldError state={state} name={name} />
    </div>
  );
}
