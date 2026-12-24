import { notFound } from "next/navigation";
import { FileSpreadsheet, FileText } from "lucide-react";
import { BackLink } from "@/components/app/back-link";
import { ImportWizard } from "@/components/assets/import-wizard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { IMPORT_COLUMNS, MAX_IMPORT_ROWS } from "@/lib/asset-import";
import { getT } from "@/lib/i18n/server";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";

export const metadata = { title: "Import assets" };

/**
 * /assets/import (Phase 9, bulk import): many assets at once from Excel or CSV.
 * Not in the sidebar: opened with the "Import" button on the All assets page.
 * Administrators and ICT Officers only. The checking is in lib/asset-import.ts,
 * the saving in ./actions.ts, the template in ./template/route.ts.
 */
export default async function ImportAssetsPage() {
  const { role } = await requireOrg();
  if (!can(role, "manageAssets")) notFound();
  const t = await getT();
  // Plain links (not <Link>): the browser downloads the file from the route handler.
  const templateHref = (format: "xlsx" | "csv") => `/assets/import/template?format=${format}`;

  return (
    <div className="grid max-w-6xl gap-6">
      <div>
        <BackLink href="/assets">{t("All assets")}</BackLink>
        <h1 className="mt-2 text-2xl font-semibold">{t("Import assets")}</h1>
        <p className="text-muted-foreground">
          {t("Add many assets at once from an Excel or CSV file (at most {max} rows per file).", { max: MAX_IMPORT_ROWS })}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("1. Download the template")}</CardTitle>
          <CardDescription>
            {t("Fill in one asset per row. The Excel template also has a Lists sheet with the categories, brands, rooms, departments and staff numbers you can use.")}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap gap-2">
            <Button asChild><a href={templateHref("xlsx")} download><FileSpreadsheet /> {t("Excel template")}</a></Button>
            <Button asChild variant="outline"><a href={templateHref("csv")} download><FileText /> {t("CSV template")}</a></Button>
          </div>
          {/* What each column means: the same list as the template (lib/asset-import.ts). */}
          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium">{t("What goes in each column?")}</summary>
            <Table className="mt-2">
              <TableHeader>
                <TableRow><TableHead>{t("Column")}</TableHead><TableHead>{t("What to write")}</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {IMPORT_COLUMNS.map((c) => (
                  <TableRow key={c.key}>
                    <TableCell className="font-medium">
                      {c.label}{c.required && <span className="text-destructive"> *</span>}
                    </TableCell>
                    <TableCell className="whitespace-normal text-muted-foreground">{c.help ? t(c.help) : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className="mt-2 text-xs text-muted-foreground">
              {t("Names must already exist in Master data (the import never adds categories, brands or rooms). The asset tag is given automatically. Photos and extra fields are added afterwards on each asset's Edit page.")}
            </p>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("2. Check the file, 3. Import")}</CardTitle>
          <CardDescription>
            {t("Choose your filled file and press Check file. Nothing is saved until every row is ready and you press Import.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ImportWizard />
        </CardContent>
      </Card>
    </div>
  );
}
