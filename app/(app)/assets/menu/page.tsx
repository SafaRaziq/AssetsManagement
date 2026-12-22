import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight, HandHelping, Package, Plus, Search } from "lucide-react";
import { TiltCard } from "@/components/assets/tilt-card";
import { CountUp } from "@/components/dashboard/count-up";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signedPhotoUrls } from "@/lib/asset-pages";
import { SECTIONS, STATUS_LABELS, type AssetStatus } from "@/lib/assets";
import { formatMoney } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata = { title: "Asset menu" };

/**
 * Asset menu (/assets/menu): the way into the asset register.
 *
 *   1. Overview card: ALL assets, their purchase value, one bar that shows the
 *      share of each status (click a status = the list filtered on it) and a
 *      search box (searches the whole register).
 *   2. One 3D tilt card per section (IT, vehicles, ...): number of assets, a
 *      few small pictures, a bar "available / in use / other" and the biggest
 *      categories. Click = that section's folders.
 *
 * The page (Server Component) loads every asset once (status, cost, category,
 * photo) and counts in JavaScript. Disposed assets are history: not counted.
 * The tilt effect is the client component components/assets/tilt-card.tsx.
 */

/** Statuses counted here (disposed is left out), with the colour of their bar part. */
const STATUS_BARS: { status: Exclude<AssetStatus, "disposed">; color: string }[] = [
  { status: "available", color: "bg-emerald-500" },
  { status: "in_use", color: "bg-blue-500" },
  { status: "under_maintenance", color: "bg-amber-500" },
  { status: "damaged", color: "bg-violet-500" },
  { status: "lost", color: "bg-red-500" },
];

/** How many small pictures a section card shows. */
const PICTURES_PER_CARD = 4;

export default async function AssetMenuPage() {
  const { organization, role } = await requireOrg();
  // Section pages are for roles that see the whole register (staff use "My assets").
  if (!can(role, "viewAllAssets")) notFound();
  const t = await getT();

  const supabase = await createClient();
  const [{ data }, { count }] = await Promise.all([
    supabase
      .from("assets")
      .select("status, purchase_cost, photo_path, category:asset_categories!inner(name, section)")
      .eq("organization_id", organization.id)
      .neq("status", "disposed")
      .order("created_at", { ascending: false }),
    // Requests waiting for a decision (number on the Asset requests button, for those who decide).
    can(role, "reviewAssetRequests")
      ? supabase.from("asset_requests").select("id", { count: "exact", head: true })
          .eq("organization_id", organization.id).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
  ]);
  const assets = data ?? [];
  const pendingRequests = count ?? 0;
  const money = (n: number) => formatMoney(n, organization.currency);

  /** Everything a card needs about a group of assets. */
  function summarise(rows: typeof assets) {
    const byStatus = Object.fromEntries(STATUS_BARS.map((b) => [b.status, rows.filter((a) => a.status === b.status).length]));
    // The biggest categories, e.g. "Laptop 40 · Desktop 30 · Monitor 21".
    const perCategory = new Map<string, number>();
    for (const a of rows) perCategory.set(a.category.name, (perCategory.get(a.category.name) ?? 0) + 1);
    const topCategories = [...perCategory.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3);
    // A few pictures, from different categories first (4 photos of the same laptop look dull).
    const withPhoto = rows.filter((a) => a.photo_path);
    const picked = new Map<string, string>(); // category -> photo path
    for (const a of withPhoto) if (picked.size < PICTURES_PER_CARD && !picked.has(a.category.name)) picked.set(a.category.name, a.photo_path!);
    const photos = [...picked.values()];
    for (const a of withPhoto) if (photos.length < PICTURES_PER_CARD && !photos.includes(a.photo_path!)) photos.push(a.photo_path!);
    return {
      total: rows.length,
      worth: rows.reduce((sum, a) => sum + Number(a.purchase_cost ?? 0), 0),
      byStatus,
      topCategories,
      photos,
    };
  }

  const all = summarise(assets);
  const sections = SECTIONS.map((s) => ({ ...s, ...summarise(assets.filter((a) => a.category.section === s.value)) }));
  // Small preview pictures (lib/photo-thumbs.ts): ~10 KB each instead of full photos.
  const photoUrls = await signedPhotoUrls(sections.flatMap((s) => s.photos), "thumb");

  return (
    <div className="grid max-w-6xl gap-6">
      {/* ---- Title + buttons ---- */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("Asset menu")}</h1>
          <p className="text-muted-foreground">{t("Choose a group of assets. Numbers do not count disposed assets.")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can(role, "manageAssets") && (
            <Button asChild variant="outline">
              <Link href="/assets/new"><Plus /> {t("New asset")}</Link>
            </Button>
          )}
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
      </div>

      {/* ---- 1. Overview: all assets ---- */}
      <section className="animate-fade-up relative overflow-hidden rounded-2xl border bg-card/85 p-6 shadow-sm backdrop-blur-sm"
        aria-label={t("All assets")}>
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-linear-to-br from-primary/12 via-transparent to-transparent" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_minmax(0,22rem)] lg:items-center">
          <div className="flex items-center gap-4">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md">
              <Package className="size-7" />
            </span>
            <div>
              <h2 className="text-lg font-semibold">{t("All assets")}</h2>
              <p className="text-sm text-muted-foreground">{t("Everything the company owns, in one list.")}</p>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <span className="text-3xl font-semibold"><CountUp value={all.total} /></span>
                <span className="text-sm text-muted-foreground">
                  {t(all.total === 1 ? "asset" : "assets")} · {t("worth {amount}", { amount: money(all.worth) })}
                </span>
              </p>
            </div>
          </div>
          {/* Search the whole register: a normal GET form, the list reads ?q= (components/assets/asset-list.tsx). */}
          <div className="grid gap-2">
            <form action="/assets" role="search" className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input name="q" placeholder={t("Search name, tag, old tag or serial")} aria-label={t("Search all assets")}
                className="h-10 bg-background pl-9" />
            </form>
            <Link href="/assets" className="inline-flex items-center gap-1 justify-self-end text-sm font-medium text-primary hover:underline">
              {t("Open the full list")} <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>

        {/* One bar: the share of each status. Each part of the legend opens the list filtered on it. */}
        <div className="relative mt-6 grid gap-3">
          <StatusBar counts={all.byStatus} total={all.total} className="h-3" />
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {STATUS_BARS.map((b) => (
              <li key={b.status}>
                <Link href={`/assets?status=${b.status}`} className="group inline-flex items-center gap-2">
                  <span className={cn("size-2.5 rounded-full", b.color)} aria-hidden />
                  <span className="text-muted-foreground group-hover:text-foreground group-hover:underline">{t(STATUS_LABELS[b.status])}</span>
                  <span className="font-semibold tabular-nums">{all.byStatus[b.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---- 2. One card per section: 3 on the first row, 2 wider ones on the second (6-column grid) ---- */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
        {sections.map((s, index) => {
          const other = s.total - s.byStatus.available - s.byStatus.in_use;
          return (
            <div key={s.value} className={cn("animate-fade-up", index < 3 ? "lg:col-span-2" : "lg:col-span-3")}
              style={{ "--i": index + 2 } as React.CSSProperties}>
              <TiltCard href={`/assets/section/${s.slug}`} label={t("Open {name}", { name: t(s.label) })}
                className={cn("bg-linear-to-br to-transparent p-5", s.tint)}>
                <div className="flex h-full flex-col gap-4">
                  {/* translateZ lifts these layers above the card: that is the 3D depth. */}
                  <div className="flex items-start gap-3 [transform:translateZ(40px)]">
                    <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl shadow-md", s.tile)}>
                      <s.icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold leading-tight">{t(s.label)}</h2>
                      <p className="mt-0.5 text-sm text-muted-foreground">{t(s.description)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-3xl font-semibold leading-none"><CountUp value={s.total} /></p>
                      <p className="mt-1 text-xs text-muted-foreground">{t(s.total === 1 ? "asset" : "assets")}</p>
                    </div>
                  </div>

                  {/* A few small pictures, overlapping like a stack of cards, and "+ the rest". */}
                  {s.photos.length > 0 && (
                    <div className="flex items-center [transform:translateZ(30px)]">
                      {s.photos.map((path) => (
                        // eslint-disable-next-line @next/next/no-img-element -- signed preview URL that expires
                        <img key={path} src={photoUrls.get(path)} alt="" loading="lazy"
                          className="-ml-2 size-12 rounded-lg border-2 border-card bg-white object-contain p-0.5 shadow-sm first:ml-0" />
                      ))}
                      {s.total > s.photos.length && (
                        <span className="-ml-2 flex h-12 min-w-12 items-center justify-center rounded-lg border-2 border-card bg-muted px-1.5 text-xs font-semibold text-muted-foreground shadow-sm">
                          +{s.total - s.photos.length}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="grid gap-2 [transform:translateZ(25px)]">
                    {s.total > 0 ? (
                      <>
                        <StatusBar counts={s.byStatus} total={s.total} className="h-2" />
                        <p className="text-xs text-muted-foreground">
                          <b className="font-semibold text-foreground">{s.byStatus.available}</b> {t("available")} ·{" "}
                          <b className="font-semibold text-foreground">{s.byStatus.in_use}</b> {t("in use")}
                          {other > 0 && <> · <b className="font-semibold text-foreground">{other}</b> {t("other")}</>}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-muted-foreground">{t("No assets yet.")}</p>
                    )}
                  </div>

                  <div className="mt-auto flex items-end justify-between gap-3 [transform:translateZ(30px)]">
                    <p className="min-w-0 text-xs text-muted-foreground">
                      {s.topCategories.map(([name, n]) => `${name} ${n}`).join(" · ")}
                      {s.total > 0 && <span className="block">{t("worth {amount}", { amount: money(s.worth) })}</span>}
                    </p>
                    <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-primary">
                      {t("Open")} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </div>
              </TiltCard>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * One thin bar split into coloured parts, one per status, as wide as its share.
 * The parts have a small gap between them and grow in from the left.
 */
function StatusBar({ counts, total, className }: { counts: Record<string, number>; total: number; className?: string }) {
  return (
    <div className={cn("flex gap-0.5 overflow-hidden rounded-full bg-muted", className)} role="img"
      aria-label={STATUS_BARS.map((b) => `${STATUS_LABELS[b.status]} ${counts[b.status]}`).join(", ")}>
      {total > 0 && STATUS_BARS.filter((b) => counts[b.status] > 0).map((b) => (
        <span key={b.status} className={cn("animate-grow-x h-full first:rounded-l-full last:rounded-r-full", b.color)}
          style={{ width: `${(counts[b.status] / total) * 100}%` }} title={`${STATUS_LABELS[b.status]}: ${counts[b.status]}`} />
      ))}
    </div>
  );
}
