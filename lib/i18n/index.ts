import { MS } from "@/lib/i18n/ms";

/**
 * Two languages: English (en, the default) and Malay (ms, Bahasa Melayu).
 *
 * How it works, in one sentence: every text on screen is written in English
 * and passed through t(); in Malay mode t() looks the English text up in the
 * dictionary lib/i18n/ms.ts and returns the Malay text. A text that is not in
 * the dictionary simply stays English, on purpose: technical words (Serial no.,
 * QR, CSV...) and pages not translated yet keep working.
 *
 * Add a translation = add ONE line to lib/i18n/ms.ts:  "English": "Melayu",
 * Texts with a number or name in them use {placeholders}:
 *   t("{n} assets", { n: 5 })  ->  "5 assets" / "5 aset"
 *
 * The choice is kept in the cookie "lang" (set by the BM / EN button).
 * Server Components: const t = await getT()     (lib/i18n/server.ts)
 * Client Components: const t = useT()           (components/i18n/language-provider.tsx)
 */
export type Lang = "en" | "ms";
export const LANGS: Lang[] = ["en", "ms"];
export const LANG_COOKIE = "lang";

export type Vars = Record<string, string | number>;
export type TFunction = (text: string, vars?: Vars) => string;

export function isLang(value: unknown): value is Lang {
  return value === "en" || value === "ms";
}

/** The text in the chosen language, with {placeholders} filled in. */
export function translate(lang: Lang, text: string, vars?: Vars): string {
  const out = lang === "ms" ? (MS[text] ?? text) : text;
  return vars ? out.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match)) : out;
}

/** A t() function for one language. */
export function makeT(lang: Lang): TFunction {
  return (text, vars) => translate(lang, text, vars);
}
