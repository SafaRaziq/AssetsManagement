import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { MaintenanceForm } from "@/components/maintenance/maintenance-form";
import { requireAssetManager } from "@/lib/asset-pages";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Edit maintenance record" };

/**
 * Update a maintenance record, e.g. Scheduled -> In progress -> Completed, and
 * fill in the cost when the invoice arrives. URL: /maintenance/<id>/edit
 * (?back=list returns to the Maintenance page instead of the asset page).
 */
export default async function EditMaintenancePage({ params, searchParams }: PageProps<"/maintenance/[id]/edit">) {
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
      <Link href={back ? "/maintenance" : `/assets/${record.asset_id}`}
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {back ? "Maintenance" : "Back to asset"}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">Edit maintenance record</h1>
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
