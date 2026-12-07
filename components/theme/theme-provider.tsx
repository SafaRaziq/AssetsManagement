"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * Light/dark mode for the whole app (uses the "next-themes" package).
 * - attribute="class": adds class="dark" on <html>; Tailwind's `dark:` styles
 *   and the colours in globals.css (.dark { ... }) react to it.
 * - The choice is saved in localStorage, so it is remembered on every visit.
 * - defaultTheme="system": first visit follows the computer's own setting.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </NextThemesProvider>
  );
}
