import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AssetForm } from "@/components/assets/asset-form";
import { loadAssetFormOptions, requireAssetManager, signedPhotoUrls } from "@/lib/asset-pages";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Edit asset" };

export default async function EditAssetPage({ params }: PageProps<"/assets/[id]/edit">) {
  const { id } = await params;
  const { organization } = await requireAssetManager();
  const supabase = await createClient();

  const { data: asset } = await supabase
    .from("assets")
    // One string literal, so Supabase can work out the TypeScript type of the result.
    .select("id, asset_tag, name, category_id, department_id, location_id, status, serial_number, old_tag, brand_id, model_id, purchase_date, purchase_cost, supplier, warranty_expiry, notes, custom_fields, photo_path")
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
      <Link href={`/assets/${asset.id}`} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Back to asset
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">Edit {asset.name}</h1>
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
