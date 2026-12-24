"use client";

import { useId, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { useT } from "@/components/i18n/language-provider";
import { selectClass } from "@/components/master-data/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STATUS_LABELS } from "@/lib/assets";
import type { PickerAsset } from "@/lib/asset-picker";
import { cn } from "@/lib/utils";

/** How many suggestions are shown at once (type more to narrow the list). */
const MAX_SUGGESTIONS = 8;

type Props = {
  /** All assets you may choose from (loaded by the page with fetchPickerAssets). */
  assets: PickerAsset[];
  /** Name of the hidden form field that carries the chosen asset's id. */
  name?: string;
  /** id of the search box, so a <Label htmlFor=…> points at it. */
  inputId?: string;
  defaultValue?: string;
  /** Called with the new asset id ("" when cleared), e.g. to show its current holder. */
  onChange?: (assetId: string) => void;
  /** An asset must be chosen: the search box is "required" while nothing is chosen,
   *  so the browser (and "Next" in a step-by-step form) asks for it. */
  required?: boolean;
};

/**
 * Searchable asset picker, for when a plain drop-down would be far too long.
 *
 *   1. (optional) choose a category      → only those assets are searched
 *   2. type part of the tag, old tag, name, serial number, holder or category
 *   3. pick one of the suggestions (mouse, or arrow keys + Enter)
 *
 * The chosen asset is shown as a small card with an × to choose again.
 * The id goes to the server in a hidden <input name="assetId">, so the form's
 * Server Action reads it exactly like the old <select>.
 */
export function AssetPicker({ assets, name = "assetId", inputId = "f-assetId", defaultValue = "", onChange, required = false }: Props) {
  const listId = useId();
  const [selectedId, setSelectedId] = useState(defaultValue);
  const [categoryId, setCategoryId] = useState("");
  const t = useT();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  // Which suggestion the arrow keys point at.
  const [active, setActive] = useState(0);

  const selected = assets.find((a) => a.id === selectedId);

  // The categories that have assets, with how many each ("Laptop (12)").
  const categories = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const a of assets) {
      const c = counts.get(a.categoryId) ?? { name: a.categoryName, count: 0 };
      c.count += 1;
      counts.set(a.categoryId, c);
    }
    return [...counts].map(([id, c]) => ({ id, ...c })).sort((x, y) => x.name.localeCompare(y.name));
  }, [assets]);

  // Assets that match the category and EVERY typed word (in any order).
  const matches = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    return assets.filter((a) => {
      if (categoryId && a.categoryId !== categoryId) return false;
      const haystack = [a.tag, a.oldTag, a.name, a.serial, a.holder, a.categoryName].filter(Boolean).join(" ").toLowerCase();
      return words.every((w) => haystack.includes(w));
    });
  }, [assets, categoryId, text]);
  const suggestions = matches.slice(0, MAX_SUGGESTIONS);

  function choose(id: string) {
    setSelectedId(id);
    setOpen(false);
    setText("");
    onChange?.(id);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter" && open && suggestions[active]) {
      event.preventDefault(); // pick the asset instead of submitting the form
      choose(suggestions[active].id);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="grid gap-2">
      <input type="hidden" name={name} value={selectedId} />

      {selected ? (
        // Step 3 done: show the chosen asset.
        <div className="flex items-start justify-between gap-3 rounded-md border bg-muted/40 px-3 py-2">
          <AssetLine asset={selected} />
          <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" aria-label={t("Choose another asset")}
            title={t("Choose another asset")} onClick={() => choose("")}>
            <X />
          </Button>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-[minmax(0,14rem)_1fr]">
          {/* Step 1: category (optional). */}
          <select aria-label={t("Category")} value={categoryId} className={selectClass}
            onChange={(e) => { setCategoryId(e.target.value); setActive(0); }}>
            <option value="">{t("All categories")} ({assets.length})</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.count})</option>)}
          </select>

          {/* Step 2: type to search; the suggestions open below. */}
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id={inputId}
              value={text}
              placeholder={t("Type tag, name, serial no. or holder…")}
              autoComplete="off"
              required={required}
              className="pl-8"
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-activedescendant={open && suggestions[active] ? `${listId}-${active}` : undefined}
              onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); }}
              onFocus={() => setOpen(true)}
              // Delay: let a click on a suggestion land before the list closes.
              onBlur={() => setTimeout(() => setOpen(false), 150)}
              onKeyDown={onKeyDown}
            />

            {/* Step 3: suggestions. */}
            {open && (
              <ul id={listId} role="listbox"
                className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
                {suggestions.map((a, i) => (
                  <li key={a.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                    // onMouseDown (not onClick) runs before the input's onBlur.
                    onMouseDown={(e) => { e.preventDefault(); choose(a.id); }}
                    onMouseEnter={() => setActive(i)}
                    className={cn("cursor-pointer rounded-sm px-2 py-1.5", i === active && "bg-accent text-accent-foreground")}>
                    <AssetLine asset={a} />
                  </li>
                ))}
                {matches.length === 0 && <li className="px-2 py-1.5 text-sm text-muted-foreground">{t("No asset matches.")}</li>}
                {matches.length > MAX_SUGGESTIONS && (
                  <li className="px-2 py-1.5 text-xs text-muted-foreground">
                    {t("{n} more — type more or choose a category to narrow the list.", { n: matches.length - MAX_SUGGESTIONS })}
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Two lines: "AST-00012 Generator Denyo 25 kVA" and "Generator · S/N … · Held by …". */
function AssetLine({ asset }: { asset: PickerAsset }) {
  const t = useT();
  const details = [
    asset.categoryName,
    asset.oldTag,
    asset.serial && `S/N ${asset.serial}`,
    asset.holder ? t("Held by {name}", { name: asset.holder }) : t("In store / not held"),
  ].filter(Boolean).join(" · ");
  return (
    <div className="min-w-0 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs">{asset.tag}</span>
        <span className="font-medium">{asset.name}</span>
        {asset.status !== "available" && asset.status !== "in_use" && (
          <Badge variant="outline" className="text-[10px]">{t(STATUS_LABELS[asset.status])}</Badge>
        )}
      </div>
      <div className="truncate text-xs text-muted-foreground">{details}</div>
    </div>
  );
}
