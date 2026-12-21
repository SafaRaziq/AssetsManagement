"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";
import { AssetPicture } from "@/components/assets/asset-picture";
import { RequestAssetButton } from "@/components/asset-requests/request-button";
import { Input } from "@/components/ui/input";
import { SPEC_KEYS, type RequestableAsset } from "@/lib/asset-requests";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/language-provider";

/**
 * The assets that can be requested right now, as picture cards: picture, name
 * and short specs (CPU, RAM, storage). Clicking a spec shows only the assets
 * with that spec. Search + category pills filter in the browser (the list is
 * short). Tag, location and OS are in the pop-up that opens with "Request".
 */

/** Short specs for a card, e.g. ["i5-1335U", "16 GB", "512GB SSD"]. */
function cardSpecs(a: RequestableAsset): string[] {
  const s = a.specs ?? {};
  const out: string[] = [];
  if (s.cpu) out.push(String(s.cpu).replace(/^(Intel Core|Intel|AMD)\s+/i, ""));
  if (s.ram_gb !== undefined && s.ram_gb !== "") out.push(`${s.ram_gb} GB`);
  if (s.storage) out.push(String(s.storage));
  return out;
}
export function AvailableAssets({ assets }: { assets: RequestableAsset[] }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  // A spec chip that was clicked, e.g. "16 GB": only assets with exactly that spec.
  const [spec, setSpec] = useState("");
  const categories = [...new Set(assets.map((a) => a.category))].sort();

  // Every typed word must appear somewhere (tag, name, brand, model, specs...).
  // A size such as "16 GB" or "1TB" is ONE search term, matched as a whole
  // (otherwise "16" would also find the tag AST-00160).
  const terms = (query.toLowerCase().match(/\d+\s*(?:gb|tb)\b|\S+/g) ?? []).map((word) => {
    const size = word.match(/^(\d+)\s*(gb|tb)$/);
    return size ? new RegExp(`(^|[^0-9])${size[1]} ?${size[2]}\\b`) : word;
  });
  const shown = assets.filter((a) => {
    if (category && a.category !== category) return false;
    if (spec && !cardSpecs(a).includes(spec)) return false;
    // The readable specs ("16 GB RAM") are searched too, so "16 GB" finds them.
    const readable = SPEC_KEYS.filter((k) => a.specs?.[k.key] !== undefined).map((k) => k.label(a.specs[k.key]));
    const text = [a.asset_tag, a.name, a.category, a.brand, a.model, a.location, ...readable]
      .join(" ").toLowerCase();
    return terms.every((w) => (typeof w === "string" ? text.includes(w) : w.test(text)));
  });

  if (assets.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">{t("Nothing to request right now.")}</p>;
  }

  const pill = (value: string, label: string, count: number) => (
    <button key={value || "all"} type="button" onClick={() => setCategory(value)}
      className={cn("rounded-full px-3 py-1 text-sm transition-colors",
        category === value ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>
      {label} <span className="opacity-70">{count}</span>
    </button>
  );

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2">
        {pill("", t("All"), assets.length)}
        {categories.map((c) => pill(c, c, assets.filter((a) => a.category === c).length))}
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Search: model, i7, 16 GB…")}
            className="pl-8" aria-label={t("Search the assets you can request")} />
        </div>
        {spec && (
          <button type="button" onClick={() => setSpec("")}
            className="flex w-full items-center justify-end gap-1 text-sm text-primary sm:w-auto"
            aria-label={`Remove the filter ${spec}`}>
            {t("Only")} <span className="rounded-md bg-primary/10 px-2 py-0.5 font-medium">{spec}</span> <X className="size-4" />
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("No match.")}</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {shown.map((a) => {
            const title = [a.brand, a.model].filter(Boolean).join(" ") || a.name;
            const blocked = a.requested
              ? a.requested_by_me
                ? t("You have already asked for this asset. Wait for the answer under My requests.")
                : t("Someone else has already asked for this asset. It is waiting for approval.")
              : null;
            return (
              <div key={a.id} className="group flex flex-col gap-3 rounded-xl border bg-card/70 p-3 transition-shadow hover:shadow-md">
                <AssetPicture photoUrl={a.photo_url} category={a.category} section={a.section} />
                <div className="min-w-0 px-1">
                  <p className="truncate font-medium" title={title}>{title}</p>
                  <p className="text-xs text-muted-foreground">{a.category}</p>
                </div>
                {cardSpecs(a).length > 0 && (
                  // Click a spec to see only the assets that have it.
                  <div className="flex flex-wrap gap-1 px-1">
                    {cardSpecs(a).map((v) => (
                      <button key={v} type="button" onClick={() => setSpec(spec === v ? "" : v)}
                        title={spec === v ? t("Show all again") : t("Show only {v}", { v })}
                        className={cn("rounded-md px-1.5 py-0.5 text-[11px] transition-colors",
                          spec === v ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary")}>
                        {v}
                      </button>
                    ))}
                  </div>
                )}
                <RequestAssetButton asset={a} blockedReason={blocked} className="mt-auto w-full"
                  blockedLabel={a.requested_by_me ? t("Requested") : t("Reserved")}
                  details={<AssetDetails asset={a} />} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Picture + the few facts worth knowing, shown at the top of the pop-up. */
function AssetDetails({ asset }: { asset: RequestableAsset }) {
  const t = useT();
  const specs = SPEC_KEYS.filter((s) => asset.specs?.[s.key] !== undefined && asset.specs[s.key] !== "")
    .map((s) => s.label(asset.specs[s.key]));
  return (
    <div className="flex gap-4">
      <AssetPicture photoUrl={asset.photo_url} category={asset.category} section={asset.section} className="w-28 shrink-0" />
      <div className="grid min-w-0 content-start gap-2 text-sm">
        {specs.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {specs.map((s) => <li key={s} className="rounded-md bg-muted px-2 py-0.5 text-xs">{s}</li>)}
          </ul>
        )}
        {asset.location && <p className="text-xs text-muted-foreground">{t("In the {location}", { location: asset.location })}</p>}
      </div>
    </div>
  );
}
