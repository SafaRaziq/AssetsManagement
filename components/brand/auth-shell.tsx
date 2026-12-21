import Link from "next/link";
import { ClipboardList, ShieldCheck, Wrench } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { FractalGlass } from "@/components/brand/fractal-glass";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { brandStyle } from "@/lib/brand-color";
import { getT } from "@/lib/i18n/server";

/**
 * Page frame for /login, /signup and /setup: fractal glass in the company colour,
 * the company name and a short welcome on the left (large screens only), and the
 * form card (children) on a frosted glass panel on the right.
 */
export async function AuthShell({ companyName, color, children }: {
  companyName: string;
  color: string;
  children: React.ReactNode;
}) {
  const t = await getT();
  return (
    <main style={brandStyle(color)} className="brand-scope relative isolate flex flex-1 items-center justify-center p-6">
      <FractalGlass fixed />
      <div className="absolute top-4 right-4 flex gap-1"><LanguageToggle /><ThemeToggle /></div>

      <div className="grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1fr_minmax(0,26rem)]">
        {/* Left: welcome text (hidden on small screens, where the card is enough). */}
        <div className="hidden lg:block">
          <Link href="/" className="inline-flex items-center gap-3 text-2xl font-semibold">
            <BrandMark large />
            {companyName}
          </Link>
          <h1 className="mt-8 max-w-md text-4xl font-bold tracking-tight text-balance">
            {t("Every company asset,")} <span className="text-primary">{t("in one place.")}</span>
          </h1>
          <ul className="mt-8 grid max-w-sm gap-3 text-sm">
            {[
              { icon: ClipboardList, text: "Register, tag and find assets in seconds" },
              { icon: Wrench, text: "Track repairs, services and who holds what" },
              { icon: ShieldCheck, text: "Roles decide who can see and change what" },
            ].map((item) => (
              <li key={item.text} className="glass-panel flex items-center gap-3 rounded-xl px-4 py-3">
                <item.icon className="size-4 text-primary" /> {t(item.text)}
              </li>
            ))}
          </ul>
        </div>

        {/* Right: the form. On small screens the company name sits above it. */}
        <div className="mx-auto grid w-full max-w-md gap-6">
          <Link href="/" className="flex items-center justify-center gap-2 text-xl font-semibold lg:hidden">
            <BrandMark />
            {companyName}
          </Link>
          {/* Cards inside get the frosted look through the [&_...] selector below. */}
          <div className="[&_[data-slot=card]]:glass-panel">{children}</div>
        </div>
      </div>
    </main>
  );
}
