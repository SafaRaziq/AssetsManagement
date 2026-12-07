import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AssetForm } from "@/components/assets/asset-form";
import { Button } from "@/components/ui/button";
import { loadAssetFormOptions, requireAssetManager } from "@/lib/asset-pages";
import { sectionBySlug } from "@/lib/assets";

export const metadata = { title: "New asset" };

/** /assets/new, or /assets/new?section=it to offer only that section's categories. */
export default async function NewAssetPage({ searchParams }: PageProps<"/assets/new">) {
  const { organization } = await requireAssetManager();
  const slug = (await searchParams).section;
  const section = typeof slug === "string" ? sectionBySlug(slug) : undefined;
  const options = await loadAssetFormOptions(organization.id, {}, section?.value);
  const back = section ? `/assets/section/${section.slug}` : "/assets";

  return (
    <div className="grid max-w-4xl gap-6">
      <Link href={back} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {section ? section.label : "All assets"}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">New asset</h1>
        <p className="text-muted-foreground">
          {section ? `Register an item in ${section.label}.` : "Register an item the company owns."}
        </p>
      </div>

      {options.categories.length === 0 ? (
        // Every asset needs a category, so categories must exist first.
        <div className="grid justify-items-start gap-3 rounded-lg border p-6">
          <p>
            Create at least one asset category {section ? `in the ${section.label} section ` : ""}first
            (e.g. Laptop, Vehicle, Furniture).
          </p>
          <Button asChild><Link href="/master-data/categories">Go to categories</Link></Button>
        </div>
      ) : (
        <AssetForm {...options} currency={organization.currency} />
      )}
    </div>
  );
}
