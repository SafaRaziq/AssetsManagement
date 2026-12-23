"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { DASHBOARD_HIDDEN_COOKIE, hiddenGroupsFrom, type DashboardGroupId } from "@/lib/dashboard";
import { cn } from "@/lib/utils";

/**
 * One group of the dashboard ("At a glance", "Needs attention", ...) with a
 * Hide / Show button. A hidden group folds up to its title line, which shows a
 * one-line summary instead (e.g. "2 waiting · 1 low stock · 0 expiring").
 * The choice is saved in a cookie (lib/dashboard.ts), so it is remembered.
 */
export function DashboardGroup({ id, title, summary, defaultHidden, children }: {
  id: DashboardGroupId;
  title: string;
  /** Shown next to the title while the group is hidden. */
  summary: string;
  defaultHidden: boolean;
  children: React.ReactNode;
}) {
  const t = useT();
  const [hidden, setHidden] = useState(defaultHidden);
  // Clip the content only while it is hidden or sliding, so card shadows are not cut off.
  const [clip, setClip] = useState(defaultHidden);

  function toggle() {
    const next = !hidden;
    setHidden(next);
    setClip(true);
    // Opening: stop clipping once the slide (0.3 s) is over.
    if (!next) setTimeout(() => setClip(false), 350);
    // Update the list of hidden groups in the cookie.
    const current = document.cookie.split("; ").find((c) => c.startsWith(`${DASHBOARD_HIDDEN_COOKIE}=`))?.split("=")[1];
    const list = new Set(hiddenGroupsFrom(current === undefined ? undefined : decodeURIComponent(current)));
    if (next) list.add(id); else list.delete(id);
    const value = [...list].join(",") || "-";
    document.cookie = `${DASHBOARD_HIDDEN_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <section aria-labelledby={`group-${id}`} className="grid">
      <div className="flex items-center gap-3 border-b pb-1.5">
        <h2 id={`group-${id}`} className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
        {hidden && <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">· {summary}</p>}
        <Button variant="ghost" size="sm" onClick={toggle} aria-expanded={!hidden} aria-controls={`group-body-${id}`}
          className="ml-auto h-7 text-muted-foreground">
          {hidden ? <><Eye /> {t("Show")}</> : <><EyeOff /> {t("Hide")}</>}
        </Button>
      </div>
      {/* Slides open / closed (grid rows 0fr <-> 1fr); `inert` keeps the keyboard out while closed. */}
      <div id={`group-body-${id}`} inert={hidden}
        className={cn("grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none",
          hidden ? "grid-rows-[0fr]" : "grid-rows-[1fr]")}>
        <div className={cn("min-h-0", clip && "overflow-hidden")}>
          <div className="grid gap-6 pt-4">{children}</div>
        </div>
      </div>
    </section>
  );
}
