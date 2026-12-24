import { notFound } from "next/navigation";
import { BackLink } from "@/components/app/back-link";
import { AssetForm } from "@/components/assets/asset-form";
import { loadAssetFormOptions, requireAssetManager, signedPhotoUrls } from "@/lib/asset-pages";
import { getT } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Edit asset" };

export default async function EditAssetPage({ params }: PageProps<"/assets/[id]/edit">) {
  const { id } = await params;
  const { organization } = await requireAssetManager();
  const supabase = await createClient();
  const t = await getT(); // English / Malay (lib/i18n)

  const { data: asset } = await supabase
    .from("assets")
    // One string literal, so Supabase can work out the TypeScript type of the result.
    .select("id, asset_tag, name, category_id, department_id, location_id, status, serial_number, old_tag, brand_id, model_id, purchase_date, purchase_cost, supplier, warranty_expiry, notes, custom_fields, photo_path, requestable, assigned_employee_id, assigned_department_id")
    .eq("organization_id", organization.id)
    .eq("id", id)
    .maybeSingle();
  if (!asset) notFound();

  const [options, photos] = await Promise.all([
    loadAssetFormOptions(organization.id, {
      categoryId: asset.category_id, departmentId: asset.department_id, locationId: asset.location_id,
      brandId: asset.brand_id, modelId: asset.model_id,
    }),
    signedPhotoUrls([asset.photo_path]),
  ]);

  return (
    <div className="grid max-w-4xl gap-6">
      <BackLink href={`/assets/${asset.id}`}>{t("Back to asset")}</BackLink>
      <div>
        <h1 className="text-2xl font-semibold">{t("Edit {name}", { name: asset.name })}</h1>
        <p className="font-mono text-sm text-muted-foreground">{asset.asset_tag}</p>
      </div>
      <AssetForm
        {...options}
        asset={asset}
        currency={organization.currency}
        photoUrl={asset.photo_path ? photos.get(asset.photo_path) : null}
      />
    </div>
  );
}
