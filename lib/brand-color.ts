import type { CSSProperties } from "react";

/**
 * The company's brand colour, used by the fractal glass design (landing, login,
 * sign-up, setup) and as the main colour inside the app (buttons, links, active
 * menu item). Administrators change it in Company settings; it is saved in
 * organizations.brand_color as "#rrggbb".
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

/* ---------------------------------------------------------------------------
 * Readability. A very light colour (e.g. light cyan) looks great in the glass,
 * but as text on a white page nobody can read it. So for text and buttons we
 * darken it (light mode) or lighten it (dark mode) step by step until it passes
 * the WCAG contrast rule of 4.5 : 1, the usual standard for readable text.
 * ------------------------------------------------------------------------- */
type Rgb = [number, number, number];

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
/** The page backgrounds from app/globals.css, as plain colours. */
const LIGHT_PAGE: Rgb = [253, 253, 254];
const DARK_PAGE: Rgb = [8, 18, 44]; // navy (dark mode)

function toRgb(hex: string): Rgb {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
}

/** Relative luminance (0 = black, 1 = white), formula from the WCAG guidelines. */
function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio between two colours: 1 (same) to 21 (black on white). */
function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Mix `rgb` with `target`: amount 0 = unchanged, 1 = fully the target. */
function mix(rgb: Rgb, target: Rgb, amount: number): Rgb {
  return rgb.map((c, i) => c + (target[i] - c) * amount) as Rgb;
}

/** The brand colour, made just dark (or light) enough to read on this background. */
function readableOn(hex: string, background: Rgb): string {
  const rgb = toRgb(hex);
  const target = luminance(background) > 0.5 ? BLACK : WHITE;
  for (let amount = 0; amount <= 1; amount += 0.05) {
    const candidate = mix(rgb, target, amount);
    if (contrast(candidate, background) >= 4.5) return toHex(candidate);
  }
  return toHex(target);
}

/** Text colour ON the colour (button labels): white or near-black, whichever reads better. */
export function textOnColor(hex: string): string {
  const rgb = toRgb(hex);
  return contrast(rgb, WHITE) >= contrast(rgb, BLACK) ? "#ffffff" : "#0b1533"; // white or navy
}

/**
 * CSS variables for an area that uses the brand colour. Put them on an element
 * together with the class "brand-scope" (app/globals.css), which turns them into
 * the normal shadcn colours (--primary, --ring, ...) for light and dark mode.
 * --glass is the exact colour, for the fractal glass background.
 */
export function brandStyle(color: string): CSSProperties {
  const c = normalizeBrandColor(color);
  const onLight = readableOn(c, LIGHT_PAGE);
  const onDark = readableOn(c, DARK_PAGE);
  return {
    "--glass": c,
    "--brand-on-light": onLight,
    "--brand-on-light-text": textOnColor(onLight),
    "--brand-on-dark": onDark,
    "--brand-on-dark-text": textOnColor(onDark),
  } as CSSProperties;
}
