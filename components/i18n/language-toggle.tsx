"use client";

import { useTransition } from "react";
import { MalaysiaFlag, UsFlag } from "@/components/i18n/flags";
import { useLang } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { setLanguage } from "@/lib/i18n/actions";
import { cn } from "@/lib/utils";

/**
 * ONE button that switches English <-> Malay. It shows the language you will
 * switch TO: Malaysian flag + "BM" while the page is in English, US flag + "EN"
 * while it is in Malay.
 */
export function LanguageToggle({ className }: { className?: string }) {
  const lang = useLang();
  const [pending, startTransition] = useTransition();
  const next = lang === "en" ? "ms" : "en";
  const label = next === "ms" ? "Tukar ke Bahasa Melayu" : "Switch to English";

  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn("gap-1.5 px-2 font-semibold", className)}
      aria-label={label}
      title={label}
      disabled={pending}
      onClick={() => startTransition(() => setLanguage(next))}
    >
      {next === "ms" ? <MalaysiaFlag /> : <UsFlag />}
      {next === "ms" ? "BM" : "EN"}
    </Button>
  );
}
