import { LOCALE, TIME_ZONE } from "@/lib/config";
import { makeT, type TFunction } from "@/lib/i18n";

/**
 * How money and dates are shown everywhere in the app. Change LOCALE / TIME_ZONE
 * in lib/config.ts to change it for the whole system.
 *
 * The time zone matters: on Vercel the server runs in UTC, so without it a time
 * like 23:30 in Kuala Lumpur would show as the day before.
 */

/** Month names, January first (translated with t(): lib/i18n/ms.ts). */
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

/** 1234 -> "1,234" */
export function formatNumber(n: number): string {
  return n.toLocaleString(LOCALE);
}

/** "MYR" -> "RM" (the symbol people know; falls back to the code). Used in front of price boxes. */
export function currencySymbol(currency: string): string {
  try {
    const parts = new Intl.NumberFormat(LOCALE, { style: "currency", currency }).formatToParts(0);
    return parts.find((p) => p.type === "currency")?.value ?? currency;
  } catch {
    return currency; // not a known currency code
  }
}

/** 4200 + "MYR" -> "MYR 4,200.00" */
export function formatMoney(amount: number | null, currency: string): string {
  if (amount === null) return "—";
  return new Intl.NumberFormat(LOCALE, { style: "currency", currency }).format(amount);
}

/**
 * "2027-03-01" -> "1 Mar 2027". Also accepts a timestamp ("2026-12-09T14:05:00Z"),
 * which is shown in the company's time zone.
 */
export function formatDate(date: string | null | undefined): string {
  if (!date) return "—";
  // A plain date has no time: read it as midnight, no time-zone shift.
  if (date.length === 10) {
    return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  return new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TIME_ZONE });
}

/** "2026-12-09T06:05:00Z" -> "9 Dec 2026, 14:05" (company time zone). */
export function formatDateTime(timestamp: string | null | undefined): string {
  if (!timestamp) return "—";
  return new Date(timestamp).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE,
  });
}

/** True when a date (e.g. warranty expiry) is in the past. */
export function isExpired(date: string | null): boolean {
  return Boolean(date) && new Date(`${date}T23:59:59`) < new Date();
}

/**
 * "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", else the date.
 * Call it on the SERVER (the browser's clock could give a different text).
 */
export function formatTimeAgo(timestamp: string, t: TFunction = makeT("en")): string {
  const minutes = Math.floor((Date.now() - new Date(timestamp).getTime()) / 60_000);
  if (minutes < 1) return t("just now");
  if (minutes < 60) return t("{n} min ago", { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("{n} h ago", { n: hours });
  const days = Math.floor(hours / 24);
  if (days === 1) return t("yesterday");
  if (days < 7) return t("{n} days ago", { n: days });
  return formatDate(timestamp);
}
