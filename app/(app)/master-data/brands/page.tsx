import { ImageIcon, Tags } from "lucide-react";
import { deleteBrand, deleteModel } from "@/app/(app)/master-data/actions";
import { BrandDialog, ModelDialog } from "@/components/master-data/brand-dialogs";
import { DeleteButton } from "@/components/master-data/delete-button";
import { FlipCard } from "@/components/master-data/flip-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SECTIONS, SECTION_LABELS } from "@/lib/assets";
import { BRAND_LOGOS_BUCKET } from "@/lib/brands";
import { activeLabel, requireMasterDataAccess } from "@/lib/master-data";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Brands & models" };

/**
 * Brands, grouped by asset section (IT assets, Company vehicles, ...).
 * Each brand is a flip card: the front shows the brand, the back its models
 * (Dell → Latitude 3430, Latitude 3530 …). A brand ticked for two sections
 * appears in both groups; it is still ONE brand in the database.
 */
export default async function BrandsPage() {
  const { organization } = await requireMasterDataAccess();
  const supabase = await createClient();
  // "models(...)" loads each brand's models in the same request (a join).
  const { data: brands } = await supabase
    .from("brands")
    .select("id, name, is_active, sections, logo_path, models(id, name, is_active)")
    .eq("organization_id", organization.id)
    .order("name");

  // Logos are in a private bucket: ask for links that work for one hour (one request for all).
  const logoPaths = (brands ?? []).map((b) => b.logo_path).filter((p): p is string => Boolean(p));
  const logoUrl = new Map<string, string>();
  if (logoPaths.length > 0) {
    const { data: signed } = await supabase.storage.from(BRAND_LOGOS_BUCKET).createSignedUrls(logoPaths, 60 * 60);
    for (const item of signed ?? []) if (item.path && item.signedUrl) logoUrl.set(item.path, item.signedUrl);
  }

  type Brand = NonNullable<typeof brands>[number];
  // One group per section, in the usual section order; empty sections are skipped.
  const groups = SECTIONS
    .map((s) => ({ ...s, brands: (brands ?? []).filter((b) => b.sections.includes(s.value)) }))
    .filter((g) => g.brands.length > 0);
  // A brand with no section ticked is never offered in the asset form: show it apart so it can be fixed.
  const noSection = (brands ?? []).filter((b) => b.sections.length === 0);

  function brandCard(b: Brand) {
    const models = [...b.models].sort((x, y) => x.name.localeCompare(y.name));
    const logo = b.logo_path ? logoUrl.get(b.logo_path) : undefined;
    return (
      <FlipCard
        key={b.id}
        frontLabel={`Show ${models.length} model${models.length === 1 ? "" : "s"}`}
        backLabel="Back"
        front={
          <div className="grid gap-3">
            <div className="flex items-start justify-between gap-2">
              <h3 className="flex items-center gap-3 text-lg font-semibold">
                {/* Logo slot: the brand's logo, or an empty frame until one is added (Edit). */}
                <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white"
                  title={logo ? `${b.name} logo` : "No logo yet: add one with Edit"}>
                  {logo
                    // eslint-disable-next-line @next/next/no-img-element -- signed Storage URL, not a static image
                    ? <img src={logo} alt={`${b.name} logo`} className="size-full object-contain p-1" />
                    : <ImageIcon className="size-4 text-muted-foreground/60" />}
                </span>
                {b.name}
                {!b.is_active && <Badge variant="outline">{activeLabel(false)}</Badge>}
              </h3>
              <div className="flex items-start">
                <BrandDialog brand={{ ...b, logoUrl: logo }} />
                <DeleteButton action={deleteBrand.bind(null, b.id)}
                  confirmMessage={`Delete the brand "${b.name}" and its ${models.length} model(s)?`} />
              </div>
            </div>
            <p className="text-3xl font-semibold tabular-nums">
              {models.length} <span className="text-sm font-normal text-muted-foreground">model{models.length === 1 ? "" : "s"}</span>
            </p>
            <div className="flex flex-wrap gap-1">
              {b.sections.map((sec) => <Badge key={sec} variant="secondary">{SECTION_LABELS[sec]}</Badge>)}
            </div>
          </div>
        }
        back={
          <div className="grid gap-1">
            <h3 className="mb-1 font-semibold">{b.name} models</h3>
            {/* Long lists scroll inside the card instead of making it very tall. */}
            <div className="max-h-56 overflow-y-auto pr-1">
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
            </div>
            <div><ModelDialog brand={b} /></div>
          </div>
        }
      />
    );
  }

  return (
    <div className="grid max-w-6xl gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Brands &amp; models</h1>
          <p className="text-muted-foreground">
            Manufacturers grouped by asset section. Turn a card over to see and edit its models.
            A brand is only offered in the sections ticked for it (e.g. Toyota only for Company vehicles).
          </p>
        </div>
        <BrandDialog />
      </div>

      {groups.map((g) => {
        const Icon = g.icon;
        return (
          <section key={g.value} className="grid gap-4">
            <h2 className="flex items-center gap-3 text-lg font-semibold">
              <span className={`flex size-9 items-center justify-center rounded-lg ${g.tile}`}>
                <Icon className="size-5" />
              </span>
              {g.label}
              <Badge variant="secondary">{g.brands.length} brand{g.brands.length === 1 ? "" : "s"}</Badge>
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{g.brands.map(brandCard)}</div>
          </section>
        );
      })}

      {noSection.length > 0 && (
        <section className="grid gap-4">
          <h2 className="flex items-center gap-3 text-lg font-semibold">
            <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Tags className="size-5" />
            </span>
            No section
            <span className="text-sm font-normal text-muted-foreground">Edit these and tick a section, or they never show in the asset form.</span>
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{noSection.map(brandCard)}</div>
        </section>
      )}

      {!brands?.length && (
        <Card><CardContent><p className="py-8 text-center text-muted-foreground">No brands yet. Add your first one.</p></CardContent></Card>
      )}
    </div>
  );
}
