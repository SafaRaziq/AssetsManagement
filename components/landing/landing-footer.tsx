import Link from "next/link";
import { Boxes } from "lucide-react";
import { APP_NAME } from "@/lib/config";

/** Bottom bar of the public landing page. */
export function LandingFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 text-sm text-muted-foreground sm:flex-row">
        <span className="flex items-center gap-2 font-medium text-foreground">
          <Boxes className="size-4" /> {APP_NAME}
        </span>
        <nav className="flex gap-6">
          <Link href="/login" className="hover:text-foreground">Log in</Link>
          <Link href="/signup" className="hover:text-foreground">Sign up</Link>
        </nav>
        <span>© {new Date().getFullYear()} {APP_NAME}</span>
      </div>
    </footer>
  );
}
