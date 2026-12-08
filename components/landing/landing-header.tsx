import Link from "next/link";
import { Boxes } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";

/**
 * Top bar of the public landing page.
 * "sticky top-0" keeps it visible while scrolling; the blur makes the content
 * underneath readable through the semi-transparent background.
 */
export function LandingHeader({ companyName }: { companyName: string }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold">
          <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Boxes className="size-4" />
          </span>
          {companyName}
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button asChild>
            <Link href="/login">Log in</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
