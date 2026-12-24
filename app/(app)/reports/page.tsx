import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { REPORTS } from "@/lib/reports";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Reports" };

/**
 * Reports overview. URL: /reports
 * One card per report (the list lives in REPORTS, lib/reports.ts).
 * Managers, Management (viewer) and Auditors; Staff get 404.
 */
export default async function ReportsPage() {
  const t = await getT(); // English / Malay (lib/i18n)
  const { role } = await requireOrg();
  if (!can(role, "viewAllAssets")) notFound();

  return (
    <div className="grid max-w-6xl gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("Reports")}</h1>
        <p className="text-muted-foreground">
          {t("Choose a report, filter it, then export it to Excel or CSV, or print it.")}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {REPORTS.map((r) => (
          <Link key={r.slug} href={`/reports/${r.slug}`} className="group rounded-xl focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
            <Card className="h-full transition-colors group-hover:border-primary/50 group-hover:bg-primary/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary"><r.icon className="size-4" /></span>
                  {t(r.title)}
                  <ChevronRight className="ml-auto size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </CardTitle>
                <CardDescription>{t(r.description)}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
