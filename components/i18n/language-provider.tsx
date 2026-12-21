"use client";

import { createContext, useContext, useMemo } from "react";
import { makeT, type Lang, type TFunction } from "@/lib/i18n";

const LanguageContext = createContext<Lang>("en");

/**
 * Gives every Client Component the chosen language. The root layout (server)
 * reads the cookie and passes it in, so the first render is already right.
 */
export function LanguageProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LanguageContext.Provider value={lang}>{children}</LanguageContext.Provider>;
}

/** The chosen language ("en" / "ms"). */
export function useLang(): Lang {
  return useContext(LanguageContext);
}

/** t() for Client Components:  const t = useT();  t("Dashboard") */
export function useT(): TFunction {
  const lang = useLang();
  return useMemo(() => makeT(lang), [lang]);
}
