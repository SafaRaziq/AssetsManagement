import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { APP_NAME } from "@/lib/config";
import { getT } from "@/lib/i18n/server";

/**
 * Minimal footer of the public pages: the name on the left, a few essential
 * links in the middle (parts of the landing page, the About page, log in and
 * sign up) and the copyright on the right.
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
  // Before the company is set up, "Sign up" is the set-up page: show it as such.
  const links = isSetUp ? LINKS : LINKS.map((l) => (l.href === "/signup" ? { ...l, label: "Set up" } : l));
  return (
    <footer className="border-t border-foreground/10">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-6 py-10 sm:flex-row sm:justify-between">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <BrandMark />
          {companyName}
        </Link>
        <nav aria-label={t("Footer")}>
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-foreground/70">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="underline-offset-4 transition-colors hover:text-foreground hover:underline">
                  {t(l.label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="text-xs text-foreground/60">
          © {new Date().getFullYear()} {companyName} · {APP_NAME}
        </p>
      </div>
    </footer>
  );
}
