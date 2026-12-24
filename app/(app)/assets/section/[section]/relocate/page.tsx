import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/app/back-link";
import { MovementHistory } from "@/components/assets/movement-history";
import { RelocateForm } from "@/components/assets/relocate-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAssetManager } from "@/lib/asset-pages";
import { fetchPickerAssets } from "@/lib/asset-picker";
import { sectionBySlug } from "@/lib/assets";
import { buildLocationTree } from "@/lib/locations";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Relocate" };

/**
 * Relocate assets of one section (menu: IT assets, then Relocate).
 * URL: /assets/section/it/relocate  (?asset=<id> pre-selects an asset)
 * Top: the form. Bottom: the latest relocations in this section.
 */
export default async function RelocatePage({ params, searchParams }: PageProps<"/assets/section/[section]/relocate">) {
  const { organization } = await requireAssetManager();
  const section = sectionBySlug((await params).section);
  if (!section) notFound();
  const wanted = (await searchParams).asset;

  const supabase = await createClient();
  const [assets, { data: employees }, { data: departments }, { data: locations }, { data: movements }] = await Promise.all([
    // Assets of this section that can still move (not disposed).
    fetchPickerAssets(supabase, organization.id, { section: section.value }),
    supabase.from("employees").select("id, full_name, job_title")
      .eq("organization_id", organization.id).eq("is_active", true).order("full_name"),
    // Departments can hold shared assets (printer, Wi-Fi, TV...).
    supabase.from("departments").select("id, name")
      .eq("organization_id", organization.id).eq("is_active", true).order("name"),
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organization.id),
    // Latest 10 relocations of assets in this section (each asset page has its full history).
    supabase.from("asset_movements")
      .select("id, moved_at, reason, from_location_id, to_location_id, from_employee:employees!asset_movements_organization_id_from_employee_id_fkey(full_name), to_employee:employees!asset_movements_organization_id_to_employee_id_fkey(full_name), from_department:departments!asset_movements_from_department_fk(name), to_department:departments!asset_movements_to_department_fk(name), mover:profiles(full_name), asset:assets!inner(id, asset_tag, name, category:asset_categories!inner(section))")
      .eq("organization_id", organization.id)
      .eq("asset.category.section", section.value)
      .order("moved_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const tree = buildLocationTree(locations ?? []);
  const pathOf = new Map(tree.map((l) => [l.id, l.path]));

  // Where each asset is now: "Aiman at HQ Shah Alam › Open office".
  const assetOptions = assets.map((a) => ({
    ...a,
    current: `${a.holder ?? "Nobody (in store)"} at ${a.locationId ? pathOf.get(a.locationId) ?? "—" : "no location"}`,
  }));

  return (
    <div className="grid max-w-6xl gap-6">
      <BackLink href={`/assets/section/${section.slug}`}>{section.label}</BackLink>
      <div>
        <h1 className="text-2xl font-semibold">Relocate · {section.label}</h1>
        <p className="text-muted-foreground">
          Give an asset to a person or a department (shared), move it to another holder or place, or return it to the store.
          Every move is kept in the asset&apos;s history.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New relocation</CardTitle>
          {employees?.length === 0 && (
            <CardDescription>
              Tip: add the people who hold assets on the <Link href="/master-data/employees" className="underline">Employees</Link> page (Master data menu).
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          {assetOptions.length ? (
            <RelocateForm
              assets={assetOptions}
              employees={(employees ?? []).map((e) => ({
                value: e.id, label: e.job_title ? `${e.full_name} — ${e.job_title}` : e.full_name,
              }))}
              departments={(departments ?? []).map((d) => ({ value: d.id, label: d.name }))}
              locations={tree.filter((l) => l.is_active).map((l) => ({ value: l.id, label: l.path }))}
              defaultAssetId={typeof wanted === "string" && assetOptions.some((a) => a.id === wanted) ? wanted : undefined}
            />
          ) : (
            <p className="text-muted-foreground">There are no assets in {section.label} yet.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent relocations</CardTitle>
          <CardDescription>The latest 10 moves in {section.label}. Open an asset to see all of its history.</CardDescription>
        </CardHeader>
        <CardContent>
          <MovementHistory movements={movements ?? []} locationPath={pathOf} showAsset />
        </CardContent>
      </Card>
    </div>
  );
}
