import Link from "next/link";
import { Boxes } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { APP_NAME } from "@/lib/config";
import { getCompanyInfo } from "@/lib/org";

/** Shared centered layout for /login and /signup, with the company name on top. */
export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const company = await getCompanyInfo();
  return (
    <main className="relative flex flex-1 flex-col items-center justify-center gap-6 bg-muted/40 p-6">
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <Link href="/" className="flex items-center gap-2 text-xl font-semibold">
        <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Boxes className="size-4" />
        </span>
        {company.name ?? APP_NAME}
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
