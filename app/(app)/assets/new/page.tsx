import Link from "next/link";
import { BackLink } from "@/components/app/back-link";
import { AssetForm } from "@/components/assets/asset-form";
import { Button } from "@/components/ui/button";
import { loadAssetFormOptions, requireAssetManager } from "@/lib/asset-pages";
import { sectionBySlug } from "@/lib/assets";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "New asset" };

/** /assets/new, or /assets/new?section=it to offer only that section's categories. */
export default async function NewAssetPage({ searchParams }: PageProps<"/assets/new">) {
  const { organization } = await requireAssetManager();
  const slug = (await searchParams).section;
  const section = typeof slug === "string" ? sectionBySlug(slug) : undefined;
  const options = await loadAssetFormOptions(organization.id, {}, section?.value);
  const t = await getT(); // English / Malay (lib/i18n)
  const back = section ? `/assets/section/${section.slug}` : "/assets";

  return (
    <div className="grid max-w-4xl gap-6">
      <BackLink href={back}>{t(section ? section.label : "All assets")}</BackLink>
      <div>
        <h1 className="text-2xl font-semibold">{t("New asset")}</h1>
        <p className="text-muted-foreground">
          {section ? t("Register an item in {section}.", { section: t(section.label) }) : t("Register an item the company owns.")}
        </p>
      </div>

      {options.categories.length === 0 ? (
        // Every asset needs a category, so categories must exist first.
        <div className="grid justify-items-start gap-3 rounded-lg border p-6">
          <p>
            {section
              ? t("Create at least one asset category in the {section} section first (e.g. Laptop, Vehicle, Furniture).", { section: t(section.label) })
              : t("Create at least one asset category first (e.g. Laptop, Vehicle, Furniture).")}
          </p>
          <Button asChild><Link href="/master-data/categories">{t("Go to categories")}</Link></Button>
        </div>
      ) : (
        <AssetForm {...options} currency={organization.currency} />
      )}
    </div>
  );
}
