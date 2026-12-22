"use client";

import { createContext, useContext, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MorphLoader } from "@/components/app/morph-loader";
import { useT } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";

/**
 * Changing a dashboard filter (a select, a section tile, a category, a point
 * on the chart) opens the dashboard again with a new URL. The server needs a
 * moment to count again, so meanwhile:
 *   - the page stays as it is (the numbers glide to the new values afterwards),
 *   - it fades a little, and a small "Updating…" pill with the morphing shape
 *     appears at the bottom right.
 * useTransition() tells us when the new page is ready (pending = false).
 */
const GoContext = createContext<(href: string) => void>(() => {});

/** go(href): open the dashboard with other filters (used by the filter bar and the chart). */
export const useDashboardGo = () => useContext(GoContext);

export function DashboardNav({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const t = useT();
  const go = (href: string) => startTransition(() => router.push(href, { scroll: false }));

  return (
    <GoContext value={go}>
      <div aria-busy={pending} className={cn("grid gap-6 transition-opacity duration-300", pending && "opacity-60")}>
        {children}
      </div>
      {pending && (
        <div role="status" className="morph-loader-appear fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full border bg-popover py-2 pl-2 pr-4 text-sm shadow-lg">
          <MorphLoader size="sm" /> {t("Updating…")}
        </div>
      )}
    </GoContext>
  );
}

/**
 * A link that changes the dashboard filters through go(), so the "Updating…"
 * pill shows. Ctrl/Cmd-click (new tab) still works like a normal link.
 */
export function DashboardLink({ href, className, style, title, children }: {
  href: string; className?: string; style?: React.CSSProperties; title?: string; children: React.ReactNode;
}) {
  const go = useDashboardGo();
  return (
    <a href={href} className={className} style={style} title={title}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // new tab / window
        e.preventDefault();
        go(href);
      }}>
      {children}
    </a>
  );
}
