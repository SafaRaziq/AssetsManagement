import { notFound } from "next/navigation";
import { AssetList } from "@/components/assets/asset-list";
import { requireAssetManager } from "@/lib/asset-pages";
import { sectionBySlug } from "@/lib/assets";

export const metadata = { title: "Assets" };

/** One section of the register, e.g. /assets/section/it or /assets/section/vehicles. */
export default async function SectionPage({ params, searchParams }: PageProps<"/assets/section/[section]">) {
  await requireAssetManager(); // staff use "My assets" instead
  const section = sectionBySlug((await params).section);
  if (!section) notFound();
  return <AssetList params={await searchParams} section={section} />;
}
