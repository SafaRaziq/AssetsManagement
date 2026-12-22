import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { APP_NAME } from "@/lib/config";
import { getT } from "@/lib/i18n/server";

/**
 * Minimal footer of the public pages, in one row: logo + company name on the
 * left, the essential links in the middle, the copyright on the right
 * ("© 2026 NEXUS · Nexus | Asset Management").
 * To add a link: add a line to LINKS (and its Malay text to lib/i18n/ms.ts).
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
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-6 px-5 py-10 sm:px-8 lg:flex-row lg:justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark />
          <span className="font-display text-2xl tracking-wide uppercase">{companyName}</span>
        </Link>
        <nav aria-label={t("Main")}>
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 font-label text-[11px] font-bold tracking-[0.15em] uppercase">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-ink/70 underline-offset-4 transition-colors hover:text-ink hover:underline">
                  {/* before the company is set up, "Sign up" is the set-up page */}
                  {t(!isSetUp && l.href === "/signup" ? "Set up" : l.label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="font-label text-[11px] tracking-[0.1em] text-ink/60">
          © {new Date().getFullYear()} {companyName} · {APP_NAME}
        </p>
      </div>
    </footer>
  );
}
