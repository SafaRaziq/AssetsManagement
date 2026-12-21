import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight, HandHelping, Package } from "lucide-react";
import { TiltCard } from "@/components/assets/tilt-card";
import { Button } from "@/components/ui/button";
import { SECTIONS, type AssetSection } from "@/lib/assets";
import { getT } from "@/lib/i18n/server";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata = { title: "Asset menu" };

/**
 * Asset menu: one 3D tilt card per asset section (IT, vehicles, ...), plus
 * "All assets". Each card shows how many assets the section has (and how many
 * are available / in use) and opens
 * that section's list. URL: /assets/menu
 *
 * The page (Server Component) counts the assets; the tilt effect is in the
 * small client component components/assets/tilt-card.tsx.
 */

/** Look of the "All assets" card; the section cards take theirs from SECTIONS (lib/assets.ts). */
const ALL_ASSETS = {
  icon: Package, description: "Everything the company owns, in one list.",
  tint: "from-blue-500/15", tile: "bg-blue-600 text-white dark:bg-blue-500",
};

export default async function AssetMenuPage() {
  const { organization, role } = await requireOrg();
  // Section pages are for roles that see the whole register (staff use "My assets").
  if (!can(role, "viewAllAssets")) notFound();

  // One small query: the status and section of every asset. Disposed assets are
  // history, so they are not counted.
  const supabase = await createClient();
  const { data } = await supabase
    .from("assets")
    .select("status, category:asset_categories!inner(section)")
    .eq("organization_id", organization.id)
    .neq("status", "disposed");
  const assets = data ?? [];
  // Requests waiting for a decision (shown on the Asset requests button for those who decide).
  const { count } = can(role, "reviewAssetRequests")
    ? await supabase.from("asset_requests").select("id", { count: "exact", head: true })
        .eq("organization_id", organization.id).eq("status", "pending")
    : { count: 0 };
  const pendingRequests = count ?? 0;

  const countOf = (section?: AssetSection) => {
    const rows = section ? assets.filter((a) => a.category.section === section) : assets;
    return {
      total: rows.length,
      available: rows.filter((a) => a.status === "available").length,
      inUse: rows.filter((a) => a.status === "in_use").length,
    };
  };

  const t = await getT();
  const cards = [
    { key: "all", href: "/assets", label: "All assets", ...ALL_ASSETS, ...countOf() },
    ...SECTIONS.map((s) => ({ ...s, key: s.value, href: `/assets/section/${s.slug}`, ...countOf(s.value) })),
  ];

  return (
    <div className="grid max-w-6xl gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("Asset menu")}</h1>
          <p className="text-muted-foreground">{t("Choose a group of assets. Numbers do not count disposed assets.")}</p>
        </div>
        {/* Asset requests: ask for an asset that is open for requests (and, for
            Administrators / ICT Officers, approve the waiting ones). */}
        <Button asChild>
          <Link href="/asset-requests">
            <HandHelping /> {t("Asset requests")}
            {pendingRequests > 0 && (
              <span className="rounded-full bg-primary-foreground/20 px-1.5 text-xs">{pendingRequests}</span>
            )}
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <TiltCard key={card.key} href={card.href} label={t("Open {name}", { name: t(card.label) })}
              className={cn("bg-linear-to-br to-transparent", card.tint)}>
              <div className="flex min-h-48 flex-col gap-4">
                {/* translateZ lifts these layers above the card: that is the 3D depth. */}
                <span className={cn("flex size-12 items-center justify-center rounded-xl shadow-md",
                  "[transform:translateZ(40px)]", card.tile)}>
                  <Icon className="size-6" />
                </span>
                <div className="[transform:translateZ(25px)]">
                  <h2 className="text-lg font-semibold">{t(card.label)}</h2>
                  <p className="text-sm text-muted-foreground">{t(card.description)}</p>
                </div>
                <div className="mt-auto flex items-end justify-between [transform:translateZ(30px)]">
                  <div>
                    <p className="text-3xl font-semibold tabular-nums">{card.total}</p>
                    <p className="text-xs text-muted-foreground">{t(card.total === 1 ? "asset" : "assets")}</p>
                    {/* Available = in the store, ready to hand out. */}
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-medium">
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                        {t("{n} available", { n: card.available })}
                      </span>
                      <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-blue-700 dark:text-blue-300">
                        {t("{n} in use", { n: card.inUse })}
                      </span>
                    </div>
                  </div>
                  <span className="flex items-center gap-1 text-sm font-medium text-primary">
                    {t("Open")} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </div>
            </TiltCard>
          );
        })}
      </div>
    </div>
  );
}
