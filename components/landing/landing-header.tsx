import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { PillLink } from "@/components/landing/parts";
import { getT } from "@/lib/i18n/server";

/**
 * Top bar of the public pages (landing + About): frosted navy glass that stays at
 * the top while scrolling (sticky; backdrop-blur blurs the page behind it).
 * Left: logo + company name. Middle: links. Right: BM / EN button, Sign up, Log in.
 */
const NAV = [
  { href: "/about", label: "About" },
  { href: "/#features", label: "Features" },
  { href: "/#asset-groups", label: "Asset groups" },
];

export async function LandingHeader({ companyName, isSetUp }: { companyName: string; isSetUp: boolean }) {
  const t = await getT();
  return (
    <header className="sticky top-0 z-40 border-b border-cream/10 bg-navy/80 text-cream backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-5 sm:px-8">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <BrandMark />
          <span className="truncate font-display text-2xl tracking-wide uppercase">{companyName}</span>
        </Link>
        <nav aria-label={t("Main")} className="hidden items-center gap-8 font-label text-xs font-bold tracking-[0.2em] uppercase md:flex">
          {NAV.map((l) => (
            <Link key={l.href} href={l.href} className="text-cream/80 transition-colors hover:text-cream">{t(l.label)}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-1 sm:gap-3">
          <LanguageToggle className="text-cream hover:bg-cream/10 hover:text-cream dark:hover:bg-cream/10" />
          {isSetUp && (
            <Link href="/signup" className="hidden px-2 font-label text-xs font-bold tracking-[0.15em] text-cream/80 uppercase hover:text-cream sm:inline">
              {t("Sign up")}
            </Link>
          )}
          <PillLink href="/login" className="h-10 px-5">{t("Log in")}</PillLink>
        </div>
      </div>
    </header>
  );
}
