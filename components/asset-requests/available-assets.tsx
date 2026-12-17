"use client";

import { useState } from "react";
import { MapPin, Search } from "lucide-react";
import { RequestAssetButton } from "@/components/asset-requests/request-button";
import { selectClass } from "@/components/master-data/fields";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SPEC_KEYS, type RequestableAsset } from "@/lib/asset-requests";

/**
 * The assets that can be requested right now, as cards, with a live search and
 * a category filter (everything happens in the browser: the list is short).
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
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        Nothing can be requested at the moment. Ask the ICT team if you need something.
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search: e.g. ThinkPad, 16 GB, i7…"
            className="pl-8" aria-label="Search the assets you can request" />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${selectClass} w-auto`}
          aria-label="Category">
          <option value="">All categories ({assets.length})</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c} ({assets.filter((a) => a.category === c).length})</option>
          ))}
        </select>
      </div>

      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No asset matches your search.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((a) => {
            const specs = SPEC_KEYS.filter((s) => a.specs?.[s.key] !== undefined && a.specs[s.key] !== "")
              .map((s) => s.label(a.specs[s.key]));
            const blocked = a.requested
              ? a.requested_by_me
                ? "You have already asked for this asset. Wait for the answer below."
                : "Someone else has already asked for this asset. It is waiting for approval."
              : null;
            return (
              <div key={a.id} className="flex flex-col gap-3 rounded-xl border bg-card/70 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-muted-foreground">{a.asset_tag}</p>
                    <p className="font-medium break-words">{a.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {[a.brand, a.model].filter(Boolean).join(" ") || a.category}
                    </p>
                  </div>
                  <Badge variant="secondary" className="shrink-0">{a.category}</Badge>
                </div>
                {specs.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5">
                    {specs.map((s) => (
                      <li key={s} className="rounded-md bg-muted px-2 py-0.5 text-xs">{s}</li>
                    ))}
                  </ul>
                )}
                <div className="mt-auto flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="size-3.5 shrink-0" /> <span className="truncate">{a.location ?? "—"}</span>
                  </span>
                  {a.requested && (
                    <span className="text-xs text-amber-700 dark:text-amber-300">
                      {a.requested_by_me ? "You asked" : "Requested"}
                    </span>
                  )}
                  <RequestAssetButton asset={a} blockedReason={blocked} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
