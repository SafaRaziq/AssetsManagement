"use client";

import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { MorphLoader } from "@/components/app/morph-loader";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * A small "+ New …" link next to a select in the asset form. Clicking it shows
 * a text box right there; "Add" saves the new item (brand or model) on the
 * server and hands it back, so the form can select it at once. The user never
 * has to leave the asset form for Master data.
 *
 * This is NOT a <form> (it lives inside the asset form, and forms cannot be
 * nested): the text box has no name, so it is never sent with the asset, and
 * Enter is caught so it doesn't submit the asset form.
 */
export function QuickAdd({ label, placeholder, onAdd }: {
  /** "brand" or "model" → "+ New brand" / "+ New model" */
  label: "brand" | "model";
  placeholder: string;
  /** Saves the name; returns an error message, or nothing when it worked. */
  onAdd: (name: string) => Promise<string | undefined>;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function add() {
    if (!name.trim()) { setError("Type a name"); return; }
    startTransition(async () => {
      const problem = await onAdd(name);
      setError(problem);
      if (!problem) { setName(""); setOpen(false); }
    });
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
        <Plus className="size-3" /> {t(label === "brand" ? "New brand" : "New model")}
      </button>
    );
  }

  return (
    <div className="grid gap-1 rounded-md border border-dashed bg-muted/40 p-2">
      <div className="flex gap-2">
        <Input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); add(); }   // don't submit the asset form
            if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
          }}
          placeholder={t(placeholder)}
          aria-label={t(label === "brand" ? "New brand name" : "New model name")}
          className="h-8"
          maxLength={100}
        />
        <Button type="button" size="sm" onClick={add} disabled={pending}>
          {pending ? <MorphLoader size="sm" tone="current" /> : <Plus />} {t("Add")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)} aria-label={t("Cancel")}>
          <X />
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{t(error)}</p>}
    </div>
  );
}
