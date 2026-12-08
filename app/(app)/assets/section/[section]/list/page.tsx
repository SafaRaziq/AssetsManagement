import { notFound } from "next/navigation";
import { AssetList } from "@/components/assets/asset-list";
import { sectionBySlug } from "@/lib/assets";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";

export const metadata = { title: "Assets" };

/**
 * One section as a searchable table with filters and pages, e.g.
 * /assets/section/it/list?q=dell. (The section's main page shows folders.)
 */
export default async function SectionListPage({ params, searchParams }: PageProps<"/assets/section/[section]/list">) {
  const { role } = await requireOrg();
  if (!can(role, "viewAllAssets")) notFound(); // staff use "My assets" instead
  const section = sectionBySlug((await params).section);
  if (!section) notFound();
  return <AssetList params={await searchParams} section={section} />;
}
