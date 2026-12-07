import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { MovementHistory } from "@/components/assets/movement-history";
import { RelocateForm } from "@/components/assets/relocate-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAssetManager } from "@/lib/asset-pages";
import { sectionBySlug } from "@/lib/assets";
import { buildLocationTree } from "@/lib/locations";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Relocate" };

/**
 * Relocate assets of one section (menu: IT assets → Relocate).
 * URL: /assets/section/it/relocate  (?asset=<id> pre-selects an asset)
 * Top: the form. Bottom: the latest relocations in this section.
 */
export default async function RelocatePage({ params, searchParams }: PageProps<"/assets/section/[section]/relocate">) {
  const { organization } = await requireAssetManager();
  const section = sectionBySlug((await params).section);
  if (!section) notFound();
  const wanted = (await searchParams).asset;

  const supabase = await createClient();
  const [{ data: assets }, { data: employees }, { data: locations }, { data: movements }] = await Promise.all([
    // Assets of this section that can still move (not disposed).
    supabase.from("assets")
      .select("id, asset_tag, old_tag, name, assigned_employee_id, location_id, holder:employees(full_name), category:asset_categories!inner(section)")
      .eq("organization_id", organization.id)
      .eq("category.section", section.value)
      .neq("status", "disposed")
      .order("asset_tag"),
    supabase.from("employees").select("id, full_name, job_title")
      .eq("organization_id", organization.id).eq("is_active", true).order("full_name"),
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organization.id),
    // Latest 50 relocations of assets in this section.
    supabase.from("asset_movements")
      .select("id, moved_at, reason, from_location_id, to_location_id, from_employee:employees!asset_movements_organization_id_from_employee_id_fkey(full_name), to_employee:employees!asset_movements_organization_id_to_employee_id_fkey(full_name), mover:profiles(full_name), asset:assets!inner(id, asset_tag, name, category:asset_categories!inner(section))")
      .eq("organization_id", organization.id)
      .eq("asset.category.section", section.value)
      .order("moved_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const tree = buildLocationTree(locations ?? []);
  const pathOf = new Map(tree.map((l) => [l.id, l.path]));

  const assetOptions = (assets ?? []).map((a) => ({
    value: a.id,
    label: [a.asset_tag, a.old_tag, a.name].filter(Boolean).join(" · "),
    employeeId: a.assigned_employee_id,
    locationId: a.location_id,
    current: `${a.holder?.full_name ?? "Nobody (in store)"} at ${a.location_id ? pathOf.get(a.location_id) ?? "—" : "no location"}`,
  }));

  return (
    <div className="grid max-w-6xl gap-6">
      <Link href={`/assets/section/${section.slug}`}
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {section.label}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">Relocate · {section.label}</h1>
        <p className="text-muted-foreground">
          Give an asset to someone, move it to another person or place, or return it to the store.
          Every move is kept in the asset&apos;s history.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New relocation</CardTitle>
          {employees?.length === 0 && (
            <CardDescription>
              Tip: add the people who hold assets under <Link href="/master-data/employees" className="underline">Master data → Employees</Link>.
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
              locations={tree.filter((l) => l.is_active).map((l) => ({ value: l.id, label: l.path }))}
              defaultAssetId={typeof wanted === "string" && assetOptions.some((a) => a.value === wanted) ? wanted : undefined}
            />
          ) : (
            <p className="text-muted-foreground">There are no assets in {section.label} yet.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent relocations</CardTitle>
          <CardDescription>The latest 50 moves in {section.label}.</CardDescription>
        </CardHeader>
        <CardContent>
          <MovementHistory movements={movements ?? []} locationPath={pathOf} showAsset />
        </CardContent>
      </Card>
    </div>
  );
}
