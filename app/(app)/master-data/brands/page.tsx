import { deleteBrand, deleteModel } from "@/app/(app)/master-data/actions";
import { BrandDialog, ModelDialog } from "@/components/master-data/brand-dialogs";
import { DeleteButton } from "@/components/master-data/delete-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SECTION_LABELS } from "@/lib/assets";
import { activeLabel, requireMasterDataAccess } from "@/lib/master-data";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Brands & models" };

/** Brands, each with its own list of models (Dell → Latitude 3430, Latitude 3530 …). */
export default async function BrandsPage() {
  const { organization } = await requireMasterDataAccess();
  const supabase = await createClient();
  // "models(...)" loads each brand's models in the same request (a join).
  const { data: brands } = await supabase
    .from("brands")
    .select("id, name, is_active, sections, models(id, name, is_active)")
    .eq("organization_id", organization.id)
    .order("name");

  return (
    <div className="grid max-w-5xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Brands &amp; models</h1>
          <p className="text-muted-foreground">
            Manufacturers and their models. In the asset form you pick a brand, then one of its models.
            A brand is only offered in the sections ticked for it (e.g. Toyota only for Company vehicles).
          </p>
        </div>
        <BrandDialog />
      </div>

      {brands?.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {brands.map((b) => {
            const models = [...b.models].sort((x, y) => x.name.localeCompare(y.name));
            return (
              <Card key={b.id}>
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
                  <CardTitle className="flex items-center gap-2">
                    {b.name}
                    {!b.is_active && <Badge variant="outline">{activeLabel(false)}</Badge>}
                  </CardTitle>
                  <div className="flex w-full flex-wrap gap-1 order-last">
                    {b.sections.map((sec) => <Badge key={sec} variant="secondary">{SECTION_LABELS[sec]}</Badge>)}
                  </div>
                  <div className="flex items-start gap-1">
                    <BrandDialog brand={b} />
                    <DeleteButton action={deleteBrand.bind(null, b.id)}
                      confirmMessage={`Delete the brand "${b.name}" and its ${models.length} model(s)?`} />
                  </div>
                </CardHeader>
                <CardContent className="grid gap-1">
                  {models.map((m) => (
                    <div key={m.id} className="flex items-start justify-between gap-2 border-b py-1 last:border-0">
                      <span className="pt-1.5 text-sm">
                        {m.name}
                        {!m.is_active && <Badge variant="outline" className="ml-2">{activeLabel(false)}</Badge>}
                      </span>
                      <div className="flex items-start">
                        <ModelDialog brand={b} model={m} />
                        <DeleteButton action={deleteModel.bind(null, m.id)} confirmMessage={`Delete the model "${m.name}"?`} />
                      </div>
                    </div>
                  ))}
                  {models.length === 0 && <p className="text-sm text-muted-foreground">No models yet.</p>}
                  <div><ModelDialog brand={b} /></div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card><CardContent><p className="py-8 text-center text-muted-foreground">No brands yet. Add your first one.</p></CardContent></Card>
      )}
    </div>
  );
}
