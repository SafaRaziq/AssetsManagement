"use client";

import { Popover } from "radix-ui";
import { BellRing, ChevronDown } from "lucide-react";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * "Needs attention" drop-down at the top right of the dashboard banner: waiting
 * requests, low stock and expiring dates in one small panel instead of three
 * big cards. The number on the button = how many things are waiting.
 */
export function AttentionMenu({ count, children }: { count: number; children: React.ReactNode }) {
  const t = useT();
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="outline" className="relative bg-card/80 backdrop-blur">
          <BellRing className={cn(count ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")} />
          {t("Needs attention")}
          <span className={cn("min-w-6 rounded-full px-1.5 text-xs font-semibold tabular-nums",
            count ? "bg-amber-500 text-white" : "bg-muted text-muted-foreground")}>{count}</span>
          <ChevronDown className="text-muted-foreground" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} collisionPadding={12}
          className="z-50 max-h-[min(70vh,560px)] w-[min(92vw,400px)] overflow-y-auto rounded-xl border bg-popover p-4 text-popover-foreground shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <div className="grid gap-5">{children}</div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
