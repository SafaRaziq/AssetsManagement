import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { SocialIcon } from "@/components/landing/social-icons";
import { APP_NAME, SOCIAL_LINKS } from "@/lib/config";
import { getT } from "@/lib/i18n/server";

/**
 * Minimal footer of the public pages:
 *   row 1: logo + company name | links in brackets: [ About ] [ Features ] ... | social icons
 *   row 2: the copyright ("© 2026 NEXUS · Nexus | Asset Management")
 * To add a link: add a line to LINKS (and its Malay text to lib/i18n/ms.ts).
 * Social media addresses: SOCIAL_LINKS in lib/config.ts (open in a new tab).
 */
const LINKS = [
  { href: "/about", label: "About" },
  { href: "/#features", label: "Features" },
  { href: "/#asset-groups", label: "Asset groups" },
  { href: "/login", label: "Log in" },
  { href: "/signup", label: "Sign up" },
];

export async function LandingFooter({ companyName, isSetUp = true }: { companyName: string; isSetUp?: boolean }) {
  const t = await getT();
  return (
    <footer className="border-t border-ink/10 bg-background/70 text-ink backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="flex flex-col items-center gap-6 py-10 lg:flex-row lg:justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-display text-2xl tracking-wide uppercase">{companyName}</span>
          </Link>

          <nav aria-label={t("Main")}>
            <ul className="flex flex-wrap justify-center gap-x-4 gap-y-2 font-label text-[11px] font-bold tracking-[0.15em] uppercase">
              {LINKS.map((l) => (
                <li key={l.href}>
                  {/* the brackets are decoration: screen readers only read the word */}
                  <Link href={l.href} className="group text-ink/75 transition-colors hover:text-ink">
                    <span aria-hidden className="text-ink/35 transition-colors group-hover:text-primary">[ </span>
                    {/* before the company is set up, "Sign up" is the set-up page */}
                    {t(!isSetUp && l.href === "/signup" ? "Set up" : l.label)}
                    <span aria-hidden className="text-ink/35 transition-colors group-hover:text-primary"> ]</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <ul className="flex items-center gap-2" aria-label={t("Social media")}>
            {SOCIAL_LINKS.map((s) => (
              <li key={s.name}>
                {/* target _blank = new tab; rel noopener noreferrer = the other site can't reach back into this one. */}
                <a href={s.url} aria-label={s.name} title={s.name} target="_blank" rel="noopener noreferrer"
                  className="flex size-9 items-center justify-center rounded-full border border-ink/15 transition-colors hover:border-ink hover:bg-ink hover:text-background">
                  <SocialIcon name={s.name} className="size-4" />
                </a>
              </li>
            ))}
          </ul>
        </div>

        <p className="border-t border-ink/10 py-5 text-center font-label text-[11px] tracking-[0.1em] text-ink/60">
          © {new Date().getFullYear()} {companyName} · {APP_NAME}
        </p>
      </div>
    </footer>
  );
}
