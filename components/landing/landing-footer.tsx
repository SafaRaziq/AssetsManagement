import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { APP_NAME } from "@/lib/config";

/**
 * Minimal footer of the public landing page: the name on the left, a few
 * essential links in the middle (they jump to parts of this page or open the
 * log-in / sign-up pages) and the copyright on the right.
 * To add a link: add a line to LINKS.
 */
const LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/#asset-groups", label: "Asset groups" },
  { href: "/login", label: "Log in" },
  { href: "/signup", label: "Sign up" },
];

export function LandingFooter({ companyName, isSetUp = true }: { companyName: string; isSetUp?: boolean }) {
  // Before the company is set up, "Sign up" is the set-up page: show it as such.
  const links = isSetUp ? LINKS : LINKS.map((l) => (l.href === "/signup" ? { ...l, label: "Set up" } : l));
  return (
    <footer className="border-t border-foreground/10">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-6 py-10 sm:flex-row sm:justify-between">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <BrandMark />
          {companyName}
        </Link>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-foreground/70">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="transition-colors hover:text-foreground hover:underline underline-offset-4">
                  {l.label}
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
