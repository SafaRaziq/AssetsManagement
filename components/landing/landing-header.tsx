import Link from "next/link";
import { Boxes } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";

/**
 * Top bar of the public landing page: a floating frosted-glass bar.
 * "sticky top-4" keeps it visible while scrolling; glass-panel (app/globals.css)
 * blurs the fractal glass behind it.
 */
export function LandingHeader({ companyName, isSetUp }: { companyName: string; isSetUp: boolean }) {
  return (
    <header className="sticky top-4 z-40 px-4">
      <div className="glass-panel mx-auto flex h-14 max-w-6xl items-center justify-between rounded-2xl px-4">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold">
          <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Boxes className="size-4" />
          </span>
          {companyName}
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {isSetUp && (
            <Button variant="ghost" asChild className="hidden sm:inline-flex">
              <Link href="/signup">Sign up</Link>
            </Button>
          )}
          <Button asChild>
            <Link href="/login">Log in</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
