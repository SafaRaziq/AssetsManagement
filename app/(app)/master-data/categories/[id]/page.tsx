import { notFound } from "next/navigation";
import { deleteCustomField } from "@/app/(app)/master-data/actions";
import { BackLink } from "@/components/app/back-link";
import { CategoryDialog } from "@/components/master-data/category-dialog";
import { CustomFieldDialog } from "@/components/master-data/custom-field-dialog";
import { DeleteButton } from "@/components/master-data/delete-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { activeLabel, requireMasterDataAccess } from "@/lib/master-data";
import { createClient } from "@/lib/supabase/server";
import { FIELD_TYPE_LABELS } from "@/lib/validations/master-data";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Category fields" };

/** One category and its custom fields. URL: /master-data/categories/<category id> */
export default async function CategoryDetailPage({ params }: PageProps<"/master-data/categories/[id]">) {
  const t = await getT(); // English / Malay (lib/i18n)
  const { id } = await params;
  const { organization } = await requireMasterDataAccess();
  const supabase = await createClient();

  const { data: category } = await supabase
    .from("asset_categories")
    .select("id, name, section, code, description, useful_life_months, min_available, is_active")
    .eq("organization_id", organization.id)
    .eq("id", id)
    .maybeSingle();
  // Not found (or another organization's category, which RLS hides) -> 404.
  if (!category) notFound();

  const { data: fields } = await supabase
    .from("custom_field_definitions")
    .select("id, field_key, label, field_type, options, is_required, sort_order, is_active")
    .eq("category_id", category.id)
    .order("sort_order")
    .order("label");

  const nextSortOrder = Math.max(0, ...(fields ?? []).map((f) => f.sort_order)) + 1;

  return (
    <div className="grid max-w-5xl gap-6">
      <BackLink href="/master-data/categories">{t("All categories")}</BackLink>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-semibold">
            {category.name}
            <Badge variant={category.is_active ? "secondary" : "outline"}>{t(activeLabel(category.is_active))}</Badge>
          </h1>
          <p className="text-muted-foreground">
            {[category.code, category.useful_life_months && t("{n} months useful life", { n: category.useful_life_months }), category.description]
              .filter(Boolean).join(" · ") || t("No details yet.")}
          </p>
        </div>
        <CategoryDialog category={category} />
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div className="grid gap-1.5">
            <CardTitle>{t("Custom fields")}</CardTitle>
            <CardDescription>
              {t("Extra information for every {name} asset, e.g. a plate number for vehicles.", { name: category.name.toLowerCase() })}
            </CardDescription>
          </div>
          <CustomFieldDialog categoryId={category.id} nextSortOrder={nextSortOrder} />
        </CardHeader>
        <CardContent>
          {fields?.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">{t("Order")}</TableHead>
                  <TableHead>{t("Label")}</TableHead>
                  <TableHead>{t("Type")}</TableHead>
                  <TableHead>{t("Required")}</TableHead>
                  <TableHead>{t("Status")}</TableHead>
                  <TableHead className="text-right">{t("Actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fields.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="text-muted-foreground">{f.sort_order}</TableCell>
                    <TableCell>
                      <div className="font-medium">{f.label}</div>
                      <div className="font-mono text-xs text-muted-foreground">{f.field_key}</div>
                    </TableCell>
                    <TableCell>
                      {t(FIELD_TYPE_LABELS[f.field_type])}
                      {Array.isArray(f.options) && (
                        <div className="max-w-56 truncate text-xs text-muted-foreground" title={f.options.join(", ")}>
                          {f.options.join(", ")}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>{t(f.is_required ? "Yes" : "No")}</TableCell>
                    <TableCell>
                      <Badge variant={f.is_active ? "secondary" : "outline"}>{t(activeLabel(f.is_active))}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-start justify-end gap-2">
                        <CustomFieldDialog categoryId={category.id} field={f} />
                        <DeleteButton action={deleteCustomField.bind(null, f.id)}
                          confirmMessage={t('Delete the field "{name}"? Values already saved on assets will no longer be shown.', { name: f.label })} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="py-8 text-center text-muted-foreground">
              {t("No custom fields yet. Assets of this category will only have the standard fields.")}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
