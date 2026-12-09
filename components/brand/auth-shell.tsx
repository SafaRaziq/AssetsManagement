import Link from "next/link";
import { Boxes, ClipboardList, ShieldCheck, Wrench } from "lucide-react";
import { FractalGlass } from "@/components/brand/fractal-glass";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { brandStyle } from "@/lib/brand-color";

/**
 * Page frame for /login, /signup and /setup: fractal glass in the company colour,
 * the company name and a short welcome on the left (large screens only), and the
 * form card (children) on a frosted glass panel on the right.
 */
export function AuthShell({ companyName, color, children }: {
  companyName: string;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <main style={brandStyle(color)} className="relative isolate flex flex-1 items-center justify-center p-6">
      <FractalGlass fixed />
      <div className="absolute top-4 right-4"><ThemeToggle /></div>

      <div className="grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1fr_minmax(0,26rem)]">
        {/* Left: welcome text (hidden on small screens, where the card is enough). */}
        <div className="hidden lg:block">
          <Link href="/" className="inline-flex items-center gap-3 text-2xl font-semibold">
            <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-lg">
              <Boxes className="size-5" />
            </span>
            {companyName}
          </Link>
          <h1 className="mt-8 max-w-md text-4xl font-bold tracking-tight text-balance">
            Every company asset, <span className="text-primary">in one place.</span>
          </h1>
          <ul className="mt-8 grid max-w-sm gap-3 text-sm">
            {[
              { icon: ClipboardList, text: "Register, tag and find assets in seconds" },
              { icon: Wrench, text: "Track repairs, services and who holds what" },
              { icon: ShieldCheck, text: "Access approved by your administrator" },
            ].map((item) => (
              <li key={item.text} className="glass-panel flex items-center gap-3 rounded-xl px-4 py-3">
                <item.icon className="size-4 text-primary" /> {item.text}
              </li>
            ))}
          </ul>
        </div>

        {/* Right: the form. On small screens the company name sits above it. */}
        <div className="mx-auto grid w-full max-w-md gap-6">
          <Link href="/" className="flex items-center justify-center gap-2 text-xl font-semibold lg:hidden">
            <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Boxes className="size-4" />
            </span>
            {companyName}
          </Link>
          {/* Cards inside get the frosted look through the [&_...] selector below. */}
          <div className="[&_[data-slot=card]]:glass-panel">{children}</div>
        </div>
      </div>
    </main>
  );
}
