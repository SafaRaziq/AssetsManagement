import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MaintenanceForm } from "@/components/maintenance/maintenance-form";
import { requireAssetManager } from "@/lib/asset-pages";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "New maintenance record" };

/**
 * New maintenance record. URL: /maintenance/new
 *   ?asset=<id>       the asset is already chosen (from the asset's page)
 *   ?type=scheduled   start as a scheduled service (from a "Service due" reminder)
 *   ?back=list        return to the Maintenance page after saving
 */
export default async function NewMaintenancePage({ searchParams }: PageProps<"/maintenance/new">) {
  const { organization } = await requireAssetManager();
  const params = await searchParams;
  const back = params.back === "list" ? "list" : undefined;
  const supabase = await createClient();

  // Every asset that can still get maintenance (disposed ones cannot).
  const { data: assets } = await supabase
    .from("assets")
    .select("id, asset_tag, old_tag, name")
    .eq("organization_id", organization.id)
    .neq("status", "disposed")
    .order("asset_tag");
  const options = (assets ?? []).map((a) => ({
    value: a.id, label: [a.asset_tag, a.old_tag, a.name].filter(Boolean).join(" · "),
  }));
  const fixedAsset = options.find((o) => o.value === params.asset);

  return (
    <div className="grid max-w-3xl gap-6">
      <Link href={fixedAsset && !back ? `/assets/${fixedAsset.value}` : "/maintenance"}
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {fixedAsset && !back ? "Back to asset" : "Maintenance"}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">New maintenance record</h1>
        <p className="text-muted-foreground">Record a repair or plan a service. You can update it later as the work goes on.</p>
      </div>
      <MaintenanceForm
        assets={options}
        fixedAsset={fixedAsset}
        currency={organization.currency}
        back={back}
        // From a "Service due" reminder: start as a scheduled service.
        defaultType={params.type === "scheduled" ? "scheduled" : "repair"}
      />
    </div>
  );
}
