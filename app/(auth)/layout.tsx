import Link from "next/link";
import { Boxes } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { APP_NAME } from "@/lib/config";

/** Shared centered layout for /login and /signup. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="relative flex flex-1 flex-col items-center justify-center gap-6 bg-muted/40 p-6">
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <Link href="/" className="flex items-center gap-2 text-xl font-semibold">
        <Boxes className="size-6" /> {APP_NAME}
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
