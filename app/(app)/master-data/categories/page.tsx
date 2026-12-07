import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { deleteCategory } from "@/app/(app)/master-data/actions";
import { CategoryDialog } from "@/components/master-data/category-dialog";
import { DeleteButton } from "@/components/master-data/delete-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SECTION_LABELS } from "@/lib/assets";
import { activeLabel, requireMasterDataAccess } from "@/lib/master-data";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Asset categories" };

export default async function CategoriesPage() {
  const { organization } = await requireMasterDataAccess();
  const supabase = await createClient();
  // "custom_field_definitions(count)" asks Supabase to count each category's fields.
  const { data: categories } = await supabase
    .from("asset_categories")
    .select("id, name, section, code, description, useful_life_months, is_active, custom_field_definitions(count)")
    .eq("organization_id", organization.id)
    .order("section")
    .order("name");

  return (
    <div className="grid max-w-5xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Asset categories</h1>
          <p className="text-muted-foreground">
            Kinds of assets, e.g. Laptop or Vehicle. Open a category to define its extra fields.
          </p>
        </div>
        <CategoryDialog />
      </div>

      <Card>
        <CardContent>
          {categories?.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Section</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Useful life</TableHead>
                  <TableHead>Custom fields</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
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
                        {c.description && <div className="text-sm text-muted-foreground">{c.description}</div>}
                      </TableCell>
                      <TableCell>{SECTION_LABELS[c.section]}</TableCell>
                      <TableCell className="font-mono text-xs">{c.code ?? "—"}</TableCell>
                      <TableCell>{c.useful_life_months ? `${c.useful_life_months} months` : "—"}</TableCell>
                      <TableCell>{fieldCount}</TableCell>
                      <TableCell>
                        <Badge variant={c.is_active ? "secondary" : "outline"}>{activeLabel(c.is_active)}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-start justify-end gap-2">
                          <Button size="sm" variant="ghost" asChild>
                            <Link href={`/master-data/categories/${c.id}`}>Fields <ChevronRight /></Link>
                          </Button>
                          <CategoryDialog category={c} />
                          <DeleteButton action={deleteCategory.bind(null, c.id)}
                            confirmMessage={`Delete the category "${c.name}" and its ${fieldCount} custom field(s)?`} />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <p className="py-8 text-center text-muted-foreground">No categories yet. Add your first one.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
