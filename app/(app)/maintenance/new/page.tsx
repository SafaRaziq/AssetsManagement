import { BackLink } from "@/components/app/back-link";
import { MaintenanceForm } from "@/components/maintenance/maintenance-form";
import { requireAssetManager } from "@/lib/asset-pages";
import { fetchPickerAssets, pickerLabel } from "@/lib/asset-picker";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "New maintenance record" };

/**
 * New maintenance record. URL: /maintenance/new
 *   ?asset=<id>       the asset is already chosen (from the asset's page)
 *   ?type=scheduled   start as a scheduled service (from a "Service due" reminder)
 *   ?back=list        return to the Maintenance page after saving
 */
export default async function NewMaintenancePage({ searchParams }: PageProps<"/maintenance/new">) {
  const t = await getT(); // English / Malay (lib/i18n)
  const { organization } = await requireAssetManager();
  const params = await searchParams;
  const back = params.back === "list" ? "list" : undefined;
  const supabase = await createClient();

  // Every asset that can still get maintenance (disposed ones cannot).
  const assets = await fetchPickerAssets(supabase, organization.id);
  const found = assets.find((a) => a.id === params.asset);
  const fixedAsset = found && { value: found.id, label: pickerLabel(found) };

  return (
    <div className="grid max-w-3xl gap-6">
      <BackLink href={fixedAsset && !back ? `/assets/${fixedAsset.value}` : "/maintenance"}>{fixedAsset && !back ? "Back to asset" : "Maintenance"}</BackLink>
      <div>
        <h1 className="text-2xl font-semibold">{t("New maintenance record")}</h1>
        <p className="text-muted-foreground">{t("Record a repair or plan a service. You can update it later as the work goes on.")}</p>
      </div>
      <MaintenanceForm
        assets={assets}
        fixedAsset={fixedAsset}
        currency={organization.currency}
        back={back}
        // From a "Service due" reminder: start as a scheduled service.
        defaultType={params.type === "scheduled" ? "scheduled" : "repair"}
      />
    </div>
  );
}
