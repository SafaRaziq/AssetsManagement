"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/i18n/language-provider";

type Choice = { name: string; label: string; value: string; options: Record<string, string> };

/**
 * The bar above the labels (hidden when printing). The options are a normal GET
 * form: changing a dropdown submits it, the URL changes and the server draws the
 * labels again. "Print" opens the browser's print dialog.
 */
export function LabelToolbar({ ids, choices, count, backHref, backLabel }: {
  ids: string[];
  choices: Choice[];
  count: number;
  backHref: string;
  backLabel: string;
}) {
  const t = useT();
  return (
    <div className="glass-panel sticky top-0 z-10 flex flex-wrap items-end gap-3 rounded-none border-x-0 border-t-0 px-4 py-3 print:hidden">
      <Button variant="ghost" asChild>
        <Link href={backHref}><ArrowLeft /> {backLabel}</Link>
      </Button>
      <form className="flex flex-wrap items-end gap-3">
        {ids.map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
        {choices.map((c) => (
          <label key={c.name} className="grid gap-1 text-xs font-medium text-muted-foreground">
            {t(c.label)}
            {/* key: a new default after the page reloads (see components/master-data/fields.tsx). */}
            <select key={c.value} name={c.name} defaultValue={c.value}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
              className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground">
              {Object.entries(c.options).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
          </label>
        ))}
        {/* Without JavaScript the dropdowns don't submit themselves: this button does. */}
        <noscript><Button type="submit" variant="secondary">{t("Apply")}</Button></noscript>
      </form>
      <div className="ml-auto flex items-center gap-3">
        <span className="text-sm text-muted-foreground">{t(count === 1 ? "{n} label" : "{n} labels", { n: count })}</span>
        <Button onClick={() => window.print()} disabled={count === 0}><Printer /> {t("Print")}</Button>
      </div>
    </div>
  );
}
