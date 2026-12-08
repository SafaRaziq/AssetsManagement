import { notFound } from "next/navigation";
import { ArrowRight, Armchair, Car, Factory, Laptop, Package, Printer, type LucideIcon } from "lucide-react";
import { TiltCard } from "@/components/assets/tilt-card";
import { SECTIONS, type AssetSection } from "@/lib/assets";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata = { title: "Asset menu" };

/**
 * Asset menu: one 3D tilt card per asset section (IT, vehicles, ...), plus
 * "All assets". Each card shows how many assets the section has and opens
 * that section's list. URL: /assets/menu
 *
 * The page (Server Component) counts the assets; the tilt effect is in the
 * small client component components/assets/tilt-card.tsx.
 */

/** Look of each card: icon, short description and colours (full class names, so Tailwind finds them). */
const LOOK: Record<AssetSection | "all", { icon: LucideIcon; text: string; tint: string; tile: string }> = {
  all: {
    icon: Package, text: "Everything the company owns, in one list.",
    tint: "from-blue-500/15", tile: "bg-blue-600 text-white dark:bg-blue-500",
  },
  it: {
    icon: Laptop, text: "Laptops, desktops, monitors, network devices.",
    tint: "from-sky-500/15", tile: "bg-sky-600 text-white dark:bg-sky-500",
  },
  vehicle: {
    icon: Car, text: "Cars, vans and lorries, with plate and road tax.",
    tint: "from-orange-500/15", tile: "bg-orange-600 text-white dark:bg-orange-500",
  },
  machinery: {
    icon: Factory, text: "Generators, compressors and site equipment.",
    tint: "from-amber-500/15", tile: "bg-amber-600 text-white dark:bg-amber-500",
  },
  furniture: {
    icon: Armchair, text: "Desks, chairs, cabinets and meeting room sets.",
    tint: "from-emerald-500/15", tile: "bg-emerald-600 text-white dark:bg-emerald-500",
  },
  office_equipment: {
    icon: Printer, text: "Printers, copiers, projectors and phones.",
    tint: "from-violet-500/15", tile: "bg-violet-600 text-white dark:bg-violet-500",
  },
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

  const countOf = (section?: AssetSection) => {
    const rows = section ? assets.filter((a) => a.category.section === section) : assets;
    return { total: rows.length, inUse: rows.filter((a) => a.status === "in_use").length };
  };

  const cards = [
    { key: "all" as const, href: "/assets", label: "All assets", ...countOf() },
    ...SECTIONS.map((s) => ({ key: s.value, href: `/assets/section/${s.slug}`, label: s.label, ...countOf(s.value) })),
  ];

  return (
    <div className="grid max-w-6xl gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Asset menu</h1>
        <p className="text-muted-foreground">Choose a group of assets. Numbers do not count disposed assets.</p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => {
          const look = LOOK[card.key];
          const Icon = look.icon;
          return (
            <TiltCard key={card.key} href={card.href} label={`Open ${card.label}`}
              className={cn("bg-linear-to-br to-transparent", look.tint)}>
              <div className="flex min-h-48 flex-col gap-4">
                {/* translateZ lifts these layers above the card: that is the 3D depth. */}
                <span className={cn("flex size-12 items-center justify-center rounded-xl shadow-md",
                  "[transform:translateZ(40px)]", look.tile)}>
                  <Icon className="size-6" />
                </span>
                <div className="[transform:translateZ(25px)]">
                  <h2 className="text-lg font-semibold">{card.label}</h2>
                  <p className="text-sm text-muted-foreground">{look.text}</p>
                </div>
                <div className="mt-auto flex items-end justify-between [transform:translateZ(30px)]">
                  <div>
                    <p className="text-3xl font-semibold tabular-nums">{card.total}</p>
                    <p className="text-xs text-muted-foreground">
                      {card.total === 1 ? "asset" : "assets"} · {card.inUse} in use
                    </p>
                  </div>
                  <span className="flex items-center gap-1 text-sm font-medium text-primary">
                    Open <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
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
