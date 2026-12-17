"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { AssetPicture } from "@/components/asset-requests/asset-picture";
import { RequestAssetButton } from "@/components/asset-requests/request-button";
import { Input } from "@/components/ui/input";
import { SPEC_KEYS, type RequestableAsset } from "@/lib/asset-requests";
import { cn } from "@/lib/utils";

/**
 * The assets that can be requested right now, as picture cards. A card only
 * shows the picture and the name; the details (specs, tag, location) are in
 * the pop-up that opens with "Request". Search + category pills filter in the
 * browser (the list is short).
 */
export function AvailableAssets({ assets }: { assets: RequestableAsset[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const categories = [...new Set(assets.map((a) => a.category))].sort();

  // Every typed word must appear somewhere (tag, name, brand, model, specs...).
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = assets.filter((a) => {
    if (category && a.category !== category) return false;
    const text = [a.asset_tag, a.name, a.category, a.brand, a.model, a.location, ...Object.values(a.specs ?? {})]
      .join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });

  if (assets.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">Nothing to request right now.</p>;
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
        {pill("", "All", assets.length)}
        {categories.map((c) => pill(c, c, assets.filter((a) => a.category === c).length))}
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search"
            className="pl-8" aria-label="Search the assets you can request" />
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No match.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {shown.map((a) => {
            const title = [a.brand, a.model].filter(Boolean).join(" ") || a.name;
            const blocked = a.requested
              ? a.requested_by_me
                ? "You have already asked for this asset. Wait for the answer under My requests."
                : "Someone else has already asked for this asset. It is waiting for approval."
              : null;
            return (
              <div key={a.id} className="group flex flex-col gap-3 rounded-xl border bg-card/70 p-3 transition-shadow hover:shadow-md">
                <AssetPicture photoUrl={a.photo_url} category={a.category} section={a.section} />
                <div className="min-w-0 px-1">
                  <p className="truncate font-medium" title={title}>{title}</p>
                  <p className="text-xs text-muted-foreground">{a.category}</p>
                </div>
                <RequestAssetButton asset={a} blockedReason={blocked} className="mt-auto w-full"
                  blockedLabel={a.requested_by_me ? "Requested" : "Reserved"}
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
        {asset.location && <p className="text-xs text-muted-foreground">In the {asset.location}</p>}
      </div>
    </div>
  );
}
