import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Link problem" };

export default async function AuthErrorPage() {
  const t = await getT(); // English / Malay (lib/i18n)
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">{t("This link is invalid or has expired")}</h1>
      <p className="max-w-md text-muted-foreground">
        {t("Confirmation links can only be used once. Try logging in, or sign up again to get a new link.")}
      </p>
      <Button asChild><Link href="/login">{t("Go to login")}</Link></Button>
    </main>
  );
}
