import type { CSSProperties } from "react";

/**
 * The company's brand colour: used by the "fractal glass" design on the landing,
 * login, sign-up and setup pages. Administrators change it in Company settings;
 * it is saved in organizations.brand_color as "#rrggbb".
 */
export const DEFAULT_BRAND_COLOR = "#2563eb";

/** Quick picks shown next to the colour picker in Company settings. */
export const BRAND_PRESETS = [
  { name: "Blue", value: "#2563eb" },
  { name: "Teal", value: "#0d9488" },
  { name: "Emerald", value: "#059669" },
  { name: "Violet", value: "#7c3aed" },
  { name: "Rose", value: "#e11d48" },
  { name: "Orange", value: "#ea580c" },
  { name: "Amber", value: "#d97706" },
  { name: "Slate", value: "#475569" },
];

/** "#2563EB" -> "#2563eb"; anything that is not a 6-digit hex colour -> the default. */
export function normalizeBrandColor(value: string | null | undefined): string {
  const v = (value ?? "").trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(v) ? v : DEFAULT_BRAND_COLOR;
}

/**
 * Text colour that stays readable ON the brand colour (button labels):
 * white on dark colours, near-black on light ones (e.g. yellow).
 * Uses the standard "relative luminance" formula from the WCAG guidelines.
 */
export function textOnColor(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.4 ? "#0b1120" : "#ffffff";
}

/**
 * CSS variables for a page area that uses the brand colour.
 * --glass feeds the fractal glass background (app/globals.css); --primary and
 * --ring make the normal shadcn buttons and focus rings use the same colour.
 */
export function brandStyle(color: string): CSSProperties {
  const c = normalizeBrandColor(color);
  return {
    "--glass": c,
    "--primary": c,
    "--primary-foreground": textOnColor(c),
    "--ring": c,
  } as CSSProperties;
}
