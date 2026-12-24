"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, Sparkles } from "lucide-react";
import { FieldError } from "@/components/forms/form-message";
import { Input } from "@/components/ui/input";
import { useT } from "@/components/i18n/language-provider";
import { Label } from "@/components/ui/label";
import { RESERVED_STAFF_NOS } from "@/lib/config";
import type { FormState } from "@/lib/form";

/** A staff number already given to someone. */
export type UsedStaffNo = { staffNo: string; name: string };

/**
 * Next free number after the highest one, keeping the same style:
 * EMP-001 … EMP-030 → "EMP-031". Null when no number ends in digits.
 */
export function nextStaffNo(used: UsedStaffNo[]): string | null {
  let best: { prefix: string; num: number; width: number } | null = null;
  for (const { staffNo } of used) {
    const match = /^(.*?)(\d+)$/.exec(staffNo.trim());
    if (!match) continue;
    const num = Number(match[2]);
    if (!best || num > best.num) best = { prefix: match[1], num, width: match[2].length };
  }
  if (!best) return null;
  // Skip the reserved numbers (EMP-001 … EMP-010).
  let next = best.num + 1;
  const make = (n: number) => best.prefix + String(n).padStart(best.width, "0");
  while (RESERVED_STAFF_NOS.includes(make(next))) next++;
  return make(next);
}

/**
 * "Staff no." in the employee form: a text box with a scrollable list under it.
 * - Typing filters the list (search by number OR by name).
 * - The first line suggests the next free number; click it to use it.
 * - "Reserved" lists EMP-001 … EMP-010 that are still free (kept for special
 *   people); click one to use it. The suggestion never takes them.
 * - The other lines are numbers already in use (with the person), so you can
 *   check a number before giving it. Picking a used one is not possible.
 */
export function StaffNoField({ state, defaultValue, used }: {
  state: FormState;
  defaultValue: string;
  /** Numbers in use by OTHER employees (when editing, the person's own number is left out). */
  used: UsedStaffNo[];
}) {
  const t = useT();
  const [value, setValue] = useState(state?.values?.staffNo ?? defaultValue);
  const [open, setOpen] = useState(false);

  const suggestion = useMemo(() => nextStaffNo(used), [used]);
  const query = value.trim().toLowerCase();
  const matches = used
    .filter((u) => !query || u.staffNo.toLowerCase().includes(query) || u.name.toLowerCase().includes(query))
    .sort((a, b) => a.staffNo.localeCompare(b.staffNo, undefined, { numeric: true }));
  // Reserved numbers nobody has yet (they match the search too).
  const freeReserved = RESERVED_STAFF_NOS.filter((no) =>
    !used.some((u) => u.staffNo.toLowerCase() === no.toLowerCase()) && (!query || no.toLowerCase().includes(query)));
  // The same number (ignoring upper/lower case) is already someone else's.
  const taken = used.find((u) => u.staffNo.toLowerCase() === query);

  return (
    <div className="relative grid gap-2">
      <Label htmlFor="f-staffNo">{t("Staff no. (optional)")}</Label>
      <Input
        id="f-staffNo"
        name="staffNo"
        value={value}
        autoComplete="off"
        placeholder={t("e.g. {no}", { no: suggestion ?? "EMP-001" })}
        onChange={(e) => { setValue(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        // Delay so a click on the list still counts before it closes.
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
        aria-invalid={Boolean(taken)}
      />

      {open && (
        <div className="absolute top-full z-50 mt-1 w-full rounded-md border bg-popover text-sm shadow-md">
          {suggestion && !used.some((u) => u.staffNo === suggestion) && (
            <button type="button" onMouseDown={(e) => e.preventDefault()}
              onClick={() => { setValue(suggestion); setOpen(false); }}
              className="flex w-full items-center gap-2 border-b px-3 py-2 text-left hover:bg-accent">
              <Sparkles className="size-4 shrink-0 text-primary" />
              <span className="font-mono font-medium whitespace-nowrap">{suggestion}</span>
              <span className="truncate text-muted-foreground">{t("next free")}</span>
            </button>
          )}
          {/* Scrolls inside the box: about 6 lines are visible at once. */}
          <div className="max-h-52 overflow-y-auto py-1">
            {freeReserved.length > 0 && (
              <>
                <p className="px-3 pt-1 pb-0.5 text-xs font-medium text-muted-foreground">{t("Reserved · free")}</p>
                {freeReserved.map((no) => (
                  <button key={no} type="button" onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { setValue(no); setOpen(false); }}
                    className="flex w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-accent">
                    <span className="shrink-0 font-mono whitespace-nowrap">{no}</span>
                    <span className="text-xs text-emerald-600 dark:text-emerald-400">{t("free · click to use")}</span>
                  </button>
                ))}
                <p className="mt-1 border-t px-3 pt-1.5 pb-0.5 text-xs font-medium text-muted-foreground">{t("In use")}</p>
              </>
            )}
            {matches.length === 0 ? (
              <p className="flex items-center gap-2 px-3 py-2 text-muted-foreground">
                <Check className="size-4 text-emerald-600" /> {t("No one has this number yet.")}
              </p>
            ) : (
              matches.map((u) => (
                <div key={u.staffNo} className="flex items-center gap-3 px-3 py-1.5">
                  <span className="shrink-0 font-mono whitespace-nowrap">{u.staffNo}</span>
                  <span className="min-w-0 truncate text-xs text-muted-foreground" title={u.name}>{u.name}</span>
                </div>
              ))
            )}
          </div>
          <p className="border-t px-3 py-1.5 text-xs text-muted-foreground">
            {t(used.length === 1 ? "{n} number in use · type to search by number or name" : "{n} numbers in use · type to search by number or name", { n: used.length })}
          </p>
        </div>
      )}

      {taken ? (
        <p className="flex items-center gap-1 text-sm text-destructive">
          <AlertTriangle className="size-4" /> {t("{no} already belongs to {name}.", { no: taken.staffNo, name: taken.name })}
        </p>
      ) : (
        <FieldError state={state} name="staffNo" />
      )}
    </div>
  );
}
