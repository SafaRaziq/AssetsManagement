"use client";

import { useState } from "react";
import { useT } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";

/**
 * The dashboard charts in tabs (Overview / Value & age / Condition & upkeep), so
 * many charts fit without one long crowded page. Only the open tab is drawn: its
 * charts animate in each time a tab is opened.
 */
export function ChartTabs({ tabs }: { tabs: { id: string; label: string; content: React.ReactNode }[] }) {
  const t = useT();
  const [open, setOpen] = useState(tabs[0]?.id);
  return (
    <section aria-label={t("Charts")} className="grid gap-4">
      <div role="tablist" className="flex flex-wrap gap-1 rounded-xl border bg-card/70 p-1 backdrop-blur sm:w-fit">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" id={`tab-${tab.id}`} aria-selected={open === tab.id}
            aria-controls={`panel-${tab.id}`} onClick={() => setOpen(tab.id)}
            className={cn("rounded-lg px-4 py-1.5 text-sm font-medium transition",
              open === tab.id ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.filter((tab) => tab.id === open).map((tab) => (
        <div key={tab.id} role="tabpanel" id={`panel-${tab.id}`} aria-labelledby={`tab-${tab.id}`} className="grid gap-6">
          {tab.content}
        </div>
      ))}
    </section>
  );
}
