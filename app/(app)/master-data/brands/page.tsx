import { Tags } from "lucide-react";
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
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Brands & models" };

/**
 * Brands, grouped by asset section (IT assets, Company vehicles, ...).
 * Each brand is a flip card (all the same size): the front shows its logo big,
 * the back its models (Dell → Latitude 3430, Latitude 3530 …). A brand ticked for two sections
 * appears in both groups; it is still ONE brand in the database.
 */
export default async function BrandsPage() {
  const t = await getT(); // English / Malay (lib/i18n)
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

  /**
   * One brand = one flip card, all the same size (h-72).
   * Front: the logo big on a white "picture", a dark fade at the bottom with the
   * name and sections on it, Edit / Delete as round buttons top right.
   * Back: the brand's models (the list scrolls inside the card).
   * `tile` = colour of the letter shown when the brand has no logo yet.
   */
  function brandCard(b: Brand, tile: string, index: number) {
    const models = [...b.models].sort((x, y) => x.name.localeCompare(y.name));
    const logo = b.logo_path ? logoUrl.get(b.logo_path) : undefined;
    const roundButton = "size-8 rounded-full border-slate-200 bg-white/90 text-slate-700 shadow-sm backdrop-blur-sm hover:bg-white dark:border-slate-200 dark:bg-white/90 dark:hover:bg-white";
    return (
      // animate-fade-up + --i: the cards come in one after the other.
      <div key={b.id} className="animate-fade-up" style={{ "--i": Math.min(index, 8) } as React.CSSProperties}>
        <FlipCard
          className="h-72"
          frontLabel={t(models.length === 1 ? "{n} model" : "{n} models", { n: models.length })}
          backLabel={t("Back")}
          front={
            <>
              {/* The picture: always white (logos are made for a white background), also in dark mode. */}
              <div className="flex flex-1 items-center justify-center bg-linear-to-b from-white via-white to-slate-100 px-10 pt-8 pb-24">
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed Storage URL, not a static image
                  <img src={logo} alt={t("{name} logo", { name: b.name })}
                    className="max-h-28 max-w-[80%] object-contain transition-transform duration-500 ease-out group-hover/flip:scale-110" />
                ) : (
                  // No logo yet: the first letter in the section colour (add a logo with Edit).
                  <span title={t("No logo yet: add one with Edit")}
                    className={`flex size-24 items-center justify-center rounded-3xl text-5xl font-bold shadow-lg transition-transform duration-500 group-hover/flip:scale-110 ${tile}`}>
                    {b.name.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>

              {/* The bottom fade shadow: dark at the bottom edge, clear halfway up. */}
              <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 grid gap-1.5 p-4 pr-32 text-white">
                <h3 className="truncate text-xl font-semibold drop-shadow-sm" title={b.name}>{b.name}</h3>
                <div className="flex flex-wrap gap-1">
                  {b.sections.map((sec) => (
                    <span key={sec} className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-medium backdrop-blur-sm">
                      {t(SECTION_LABELS[sec])}
                    </span>
                  ))}
                </div>
              </div>

              {/* Top corners: "Inactive" on the left, Edit / Delete on the right. */}
              {!b.is_active && (
                <Badge variant="outline" className="absolute top-3 left-3 border-slate-300 bg-white text-slate-600">{t(activeLabel(false))}</Badge>
              )}
              <div className="absolute top-3 right-3 flex gap-1.5">
                <BrandDialog brand={{ ...b, logoUrl: logo }} triggerClassName={roundButton} />
                <DeleteButton action={deleteBrand.bind(null, b.id)} iconOnly className={roundButton + " text-destructive hover:text-destructive"}
                  confirmMessage={t('Delete the brand "{name}" and its {n} model(s)?', { name: b.name, n: models.length })} />
              </div>
            </>
          }
          back={
            <>
              <h3 className="mb-2 flex items-center gap-2 font-semibold">
                {logo && (
                  <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed Storage URL, not a static image */}
                    <img src={logo} alt="" className="size-full object-contain p-0.5" />
                  </span>
                )}
                <span className="truncate">{t("{name} models", { name: b.name })}</span>
                <Badge variant="secondary" className="ml-auto">{models.length}</Badge>
              </h3>
              {/* The list fills the card and scrolls when it is long. */}
              <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                {models.map((m) => (
                  <div key={m.id} className="flex items-start justify-between gap-2 border-b py-1 last:border-0">
                    <span className="pt-1.5 text-sm">
                      {m.name}
                      {!m.is_active && <Badge variant="outline" className="ml-2">{t(activeLabel(false))}</Badge>}
                    </span>
                    <div className="flex items-start">
                      <ModelDialog brand={b} model={m} />
                      <DeleteButton action={deleteModel.bind(null, m.id)} confirmMessage={t('Delete the model "{name}"?', { name: m.name })} />
                    </div>
                  </div>
                ))}
                {models.length === 0 && <p className="text-sm text-muted-foreground">{t("No models yet.")}</p>}
              </div>
              <div className="pt-2"><ModelDialog brand={b} /></div>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="grid max-w-6xl gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("Brands & models")}</h1>
          <p className="text-muted-foreground">
            {t("Manufacturers grouped by asset section. Press the models button to turn a card over and edit its models. A brand is only offered in the sections ticked for it (e.g. Toyota only for Company vehicles).")}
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
              {t(g.label)}
              <Badge variant="secondary">{t(g.brands.length === 1 ? "{n} brand" : "{n} brands", { n: g.brands.length })}</Badge>
            </h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{g.brands.map((b, i) => brandCard(b, g.tile, i))}</div>
          </section>
        );
      })}

      {noSection.length > 0 && (
        <section className="grid gap-4">
          <h2 className="flex items-center gap-3 text-lg font-semibold">
            <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Tags className="size-5" />
            </span>
            {t("No section")}
            <span className="text-sm font-normal text-muted-foreground">{t("Edit these and tick a section, or they never show in the asset form.")}</span>
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{noSection.map((b, i) => brandCard(b, "bg-muted text-muted-foreground", i))}</div>
        </section>
      )}

      {!brands?.length && (
        <Card><CardContent><p className="py-8 text-center text-muted-foreground">{t("No brands yet. Add your first one.")}</p></CardContent></Card>
      )}
    </div>
  );
}
