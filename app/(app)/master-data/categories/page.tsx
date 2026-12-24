import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { deleteCategory } from "@/app/(app)/master-data/actions";
import { CategoryDialog } from "@/components/master-data/category-dialog";
import { DeleteButton } from "@/components/master-data/delete-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SECTIONS } from "@/lib/assets";
import { activeLabel, requireMasterDataAccess } from "@/lib/master-data";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Asset categories" };

export default async function CategoriesPage() {
  const t = await getT(); // English / Malay (lib/i18n)
  const { organization } = await requireMasterDataAccess();
  const supabase = await createClient();
  // "custom_field_definitions(count)" asks Supabase to count each category's fields.
  const { data } = await supabase
    .from("asset_categories")
    .select("id, name, section, code, description, useful_life_months, min_available, is_active, custom_field_definitions(count)")
    .eq("organization_id", organization.id);
  const categories = data ?? [];

  // One card per asset group (IT assets, Company vehicles, ...), in the same order as the
  // menu. Inside a group the categories are sorted A-Z (ignoring capital letters).
  const groups = SECTIONS.map((section) => ({
    section,
    categories: categories
      .filter((c) => c.section === section.value)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
  }));

  return (
    <div className="grid max-w-5xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("Asset categories")}</h1>
          <p className="text-muted-foreground">
            {t("Kinds of assets, e.g. Laptop or Vehicle, grouped by asset group. Open a category to define its extra fields.")}
          </p>
        </div>
        <CategoryDialog />
      </div>

      {/* Quick jump links to each group. */}
      <nav aria-label={t("Asset groups")} className="flex flex-wrap gap-2">
        {groups.map(({ section, categories }) => (
          <a key={section.value} href={`#group-${section.slug}`}
            className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-sm hover:bg-muted">
            <section.icon className="size-4" />
            {t(section.label)}
            <span className="text-muted-foreground tabular-nums">{categories.length}</span>
          </a>
        ))}
      </nav>

      {groups.map(({ section, categories }) => (
        <Card key={section.value} id={`group-${section.slug}`} className="scroll-mt-20">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-3 text-lg">
              <span className={cn("grid size-9 place-items-center rounded-lg", section.tile)}>
                <section.icon className="size-5" />
              </span>
              <span>
                {t(section.label)}
                <span className="block text-sm font-normal text-muted-foreground">
                  {t(categories.length === 1 ? "{n} category" : "{n} categories", { n: categories.length })} · {t(section.description)}
                </span>
              </span>
            </CardTitle>
            <CategoryDialog defaultSection={section.value} small />
          </CardHeader>
          <CardContent>
            {categories.length ? (
              // Fixed column widths so the columns line up from one group card to the next.
              <Table className="min-w-[860px] table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("Name")}</TableHead>
                    <TableHead className="w-20">{t("Code")}</TableHead>
                    <TableHead className="w-28">{t("Useful life")}</TableHead>
                    <TableHead className="w-28">{t("Custom fields")}</TableHead>
                    <TableHead className="w-28" title={t("Low stock alert on the dashboard")}>{t("Min. available")}</TableHead>
                    <TableHead className="w-24">{t("Status")}</TableHead>
                    <TableHead className="w-72 text-right">{t("Actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categories.map((c) => {
                    const fieldCount = c.custom_field_definitions[0]?.count ?? 0;
                    return (
                      <TableRow key={c.id}>
                        <TableCell>
                          <Link href={`/master-data/categories/${c.id}`} className="font-medium hover:underline">
                            {c.name}
                          </Link>
                          {c.description && (
                            <div className="truncate text-sm text-muted-foreground">{c.description}</div>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs">{c.code ?? "—"}</TableCell>
                        <TableCell>{c.useful_life_months ? t("{n} months", { n: c.useful_life_months }) : "—"}</TableCell>
                        <TableCell>{fieldCount}</TableCell>
                        <TableCell>{c.min_available ?? "—"}</TableCell>
                        <TableCell>
                          <Badge variant={c.is_active ? "secondary" : "outline"}>{t(activeLabel(c.is_active))}</Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-start justify-end gap-2">
                            <Button size="sm" variant="ghost" asChild>
                              <Link href={`/master-data/categories/${c.id}`}>{t("Fields")} <ChevronRight /></Link>
                            </Button>
                            <CategoryDialog category={c} />
                            <DeleteButton action={deleteCategory.bind(null, c.id)}
                              confirmMessage={t('Delete the category "{name}" and its {n} custom field(s)?', { name: c.name, n: fieldCount })} />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <p className="py-4 text-center text-sm text-muted-foreground">{t("No categories in this group yet.")}</p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
