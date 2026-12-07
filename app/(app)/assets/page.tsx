import { AssetList } from "@/components/assets/asset-list";

export const metadata = { title: "Assets" };

/** All assets (managers) or "My assets" (staff: RLS returns only theirs). */
export default async function AssetsPage({ searchParams }: PageProps<"/assets">) {
  return <AssetList params={await searchParams} />;
}
