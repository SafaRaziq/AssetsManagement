import { BackLink } from "@/components/app/back-link";
import { DisposalRequestForm } from "@/components/disposals/request-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAssetManager } from "@/lib/asset-pages";
import { fetchPickerAssets, pickerLabel } from "@/lib/asset-picker";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Request disposal" };

/**
 * Step 1 of the disposal workflow. URL: /disposals/new  (?asset=<id> from an asset's page)
 * Administrator and ICT Officer only (others get 404).
 */
export default async function NewDisposalPage({ searchParams }: PageProps<"/disposals/new">) {
  const t = await getT(); // English / Malay (lib/i18n)
  const { organization } = await requireAssetManager();
  const wanted = (await searchParams).asset;
  const supabase = await createClient();

  // Assets that can still be disposed of, minus those that already have an open request.
  const [assets, { data: open }] = await Promise.all([
    fetchPickerAssets(supabase, organization.id),
    supabase.from("disposal_requests").select("asset_id")
      .eq("organization_id", organization.id).in("status", ["pending", "approved"]),
  ]);
  const busy = new Set((open ?? []).map((r) => r.asset_id));
  const choices = assets.filter((a) => !busy.has(a.id));
  const found = choices.find((a) => a.id === wanted);

  return (
    <div className="grid max-w-3xl gap-6">
      <BackLink href={found ? `/assets/${found.id}` : "/disposals"}>{t(found ? "Back to asset" : "Disposals")}</BackLink>
      <div>
        <h1 className="text-2xl font-semibold">{t("Request disposal")}</h1>
        <p className="text-muted-foreground">
          {t("An Administrator (not you) approves or rejects the request. Nothing changes on the asset until it is marked as disposed.")}
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t("The request")}</CardTitle>
          <CardDescription>{t("Assets that already have an open request are not in the list.")}</CardDescription>
        </CardHeader>
        <CardContent>
          <DisposalRequestForm
            assets={choices}
            fixedAsset={found && { id: found.id, label: pickerLabel(found) }}
            currency={organization.currency}
          />
        </CardContent>
      </Card>
    </div>
  );
}
