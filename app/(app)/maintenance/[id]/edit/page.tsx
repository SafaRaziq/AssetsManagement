import { notFound } from "next/navigation";
import { BackLink } from "@/components/app/back-link";
import { MaintenanceForm } from "@/components/maintenance/maintenance-form";
import { requireAssetManager } from "@/lib/asset-pages";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Edit maintenance record" };

/**
 * Update a maintenance record, e.g. Scheduled -> In progress -> Completed, and
 * fill in the cost when the invoice arrives. URL: /maintenance/<id>/edit
 * (?back=list returns to the Maintenance page instead of the asset page).
 */
export default async function EditMaintenancePage({ params, searchParams }: PageProps<"/maintenance/[id]/edit">) {
  const t = await getT(); // English / Malay (lib/i18n)
  const { id } = await params;
  const back = (await searchParams).back === "list" ? "list" : undefined;
  const { organization } = await requireAssetManager();
  const supabase = await createClient();

  const { data: record } = await supabase
    .from("maintenance_records")
    .select("id, asset_id, type, status, title, description, vendor, cost, scheduled_date, started_on, completed_on, next_due_date, asset:assets(asset_tag, old_tag, name)")
    .eq("organization_id", organization.id)
    .eq("id", id)
    .maybeSingle();
  if (!record || !record.asset) notFound();

  const assetLabel = [record.asset.asset_tag, record.asset.old_tag, record.asset.name].filter(Boolean).join(" · ");

  return (
    <div className="grid max-w-3xl gap-6">
      <BackLink href={`/maintenance/${record.id}${back ? "?back=list" : ""}`}>Back to job</BackLink>
      <div>
        <h1 className="text-2xl font-semibold">{t("Edit maintenance record")}</h1>
        <p className="text-muted-foreground">{record.title}</p>
      </div>
      <MaintenanceForm
        assets={[]}
        fixedAsset={{ value: record.asset_id, label: assetLabel }}
        record={record}
        currency={organization.currency}
        back={back}
      />
    </div>
  );
}
