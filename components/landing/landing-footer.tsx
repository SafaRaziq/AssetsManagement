import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { APP_NAME, APP_SHORT_NAME } from "@/lib/config";
import { getT } from "@/lib/i18n/server";

/**
 * Footer of the public pages: logo + one sentence, two short link lists, the
 * product name in giant faint letters, and the copyright line.
 * To add a link: add it to LINKS (and its Malay text to lib/i18n/ms.ts).
 */
const LINKS = [
  {
    title: "Explore",
    links: [
      { href: "/about", label: "About" },
      { href: "/#features", label: "Features" },
      { href: "/#asset-groups", label: "Asset groups" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/login", label: "Log in" },
      { href: "/signup", label: "Sign up" },
    ],
  },
];

export async function LandingFooter({ companyName, isSetUp = true }: { companyName: string; isSetUp?: boolean }) {
  const t = await getT();
  return (
    <footer className="overflow-hidden text-cream">
      <div className="mx-auto max-w-7xl px-5 pt-20 sm:px-8">
        <div className="grid gap-10 sm:grid-cols-[2fr_1fr_1fr]">
          <div>
            <Link href="/" className="flex items-center gap-2.5">
              <BrandMark />
              <span className="font-display text-2xl tracking-wide uppercase">{companyName}</span>
            </Link>
            <p className="mt-4 max-w-sm text-cream/60">
              {t("Know where every company asset is, who has it, and what condition it is in.")}
            </p>
          </div>
          {LINKS.map((group) => (
            <nav key={group.title} aria-label={t(group.title)}>
              <p className="font-label text-[11px] font-bold tracking-[0.2em] text-cream/50 uppercase">{t(group.title)}</p>
              <ul className="mt-4 space-y-2.5">
                {group.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-cream/85 underline-offset-4 hover:text-cream hover:underline">
                      {/* before the company is set up, "Sign up" is the set-up page */}
                      {t(!isSetUp && l.href === "/signup" ? "Set up" : l.label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        {/* the product name in giant faint letters, as a closing signature */}
        <p aria-hidden className="mt-16 text-center font-display text-[38vw] leading-[0.78] whitespace-nowrap text-cream/[0.06] uppercase select-none lg:text-[30rem]">
          {APP_SHORT_NAME}
        </p>

        <div className="flex flex-col gap-3 border-t border-cream/10 py-6 font-label text-[11px] tracking-[0.15em] text-cream/50 uppercase sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} {companyName} · {APP_NAME}</p>
          <a href="#top" className="hover:text-cream">{t("Back to top")} ↑</a>
        </div>
      </div>
    </footer>
  );
}
