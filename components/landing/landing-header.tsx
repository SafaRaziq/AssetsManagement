import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { getT } from "@/lib/i18n/server";

/**
 * Top bar of the public pages (landing + About): a floating frosted-glass bar.
 * "sticky top-4" keeps it visible while scrolling; glass-panel (app/globals.css)
 * blurs the fractal glass behind it. The BM / EN button switches the language.
 */
export async function LandingHeader({ companyName, isSetUp }: { companyName: string; isSetUp: boolean }) {
  const t = await getT();
  return (
    <header className="sticky top-4 z-40 px-4">
      <div className="glass-panel mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 rounded-2xl px-3 sm:px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2 text-lg font-semibold">
          <BrandMark />
          <span className="truncate">{companyName}</span>
        </Link>
        <nav className="hidden items-center gap-1 text-sm md:flex" aria-label={t("Main")}>
          <Button variant="ghost" size="sm" asChild><Link href="/about">{t("About")}</Link></Button>
          <Button variant="ghost" size="sm" asChild><Link href="/#features">{t("Features")}</Link></Button>
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <LanguageToggle />
          <ThemeToggle />
          {isSetUp && (
            <Button variant="ghost" asChild className="hidden sm:inline-flex">
              <Link href="/signup">{t("Sign up")}</Link>
            </Button>
          )}
          <Button asChild>
            <Link href="/login">{t("Log in")}</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
