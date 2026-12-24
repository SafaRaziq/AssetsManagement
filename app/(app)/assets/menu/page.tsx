import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight, HandHelping, Plus, Search } from "lucide-react";
import { AssetPicture } from "@/components/assets/asset-picture";
import { TiltCard } from "@/components/assets/tilt-card";
import { CountUp } from "@/components/dashboard/count-up";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { displayPhotoUrls, signedPhotoUrls } from "@/lib/asset-pages";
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
 *   1. Hero in the company colour: ALL assets in a ring that shows the share
 *      of each status (it draws itself when the page opens), the purchase
 *      value, one pill per status (click = the list filtered on it) and a
 *      search box (searches the whole register).
 *   2. One 3D tilt card per section (IT, vehicles, ...): number of assets, a
 *      few small pictures (they fan out on hover), a bar "available / in use /
 *      other" and the biggest categories. Click = that section's folders.
 *   3. "Recently added": the newest assets on a strip that scrolls by itself
 *      (pauses under the mouse; click a picture = that asset).
 * Animations: CSS only (block "Asset menu" in app/globals.css), all switched
 * off for people who ask their computer for less motion.
 *
 * The page (Server Component) loads every asset once (status, cost, category,
 * photo) and counts in JavaScript. Disposed assets are history: not counted.
 * The tilt effect is the client component components/assets/tilt-card.tsx.
 */

/** Statuses counted here (disposed is left out), with the colour of their bar part. */
const STATUS_BARS: { status: Exclude<AssetStatus, "disposed">; color: string; hex: string }[] = [
  { status: "available", color: "bg-emerald-500", hex: "#10b981" },
  { status: "in_use", color: "bg-blue-500", hex: "#3b82f6" },
  { status: "under_maintenance", color: "bg-amber-500", hex: "#f59e0b" },
  { status: "damaged", color: "bg-violet-500", hex: "#8b5cf6" },
  { status: "lost", color: "bg-red-500", hex: "#ef4444" },
];

/** How many of the newest assets the "Recently added" strip shows. */
const RECENT_COUNT = 12;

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
      .select("id, name, asset_tag, status, purchase_cost, photo_path, category:asset_categories!inner(name, section)")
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
  // The newest assets (the list is already sorted newest first) and their pictures
  // (own photo, or a photo of the same model; else the category icon).
  const recent = assets.slice(0, RECENT_COUNT);
  const [photoUrls, recentPhotos] = await Promise.all([
    signedPhotoUrls(sections.flatMap((s) => s.photos), "thumb"),
    displayPhotoUrls(recent.map((a) => a.id), "thumb"),
  ]);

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

      {/* ---- 1. Hero: all assets ---- */}
      <section className="animate-fade-up relative overflow-hidden rounded-3xl bg-linear-to-br from-primary via-primary to-primary/75 p-6 text-primary-foreground shadow-xl sm:p-8 dark:border dark:border-white/10 dark:from-primary/45 dark:via-primary/25 dark:to-primary/10 dark:text-foreground"
        aria-label={t("All assets")}>
        {/* Decoration: two soft lights that drift slowly, and a dot pattern fading to the left. */}
        <span aria-hidden className="menu-orb pointer-events-none absolute -top-28 -right-20 size-80 rounded-full bg-white/25 blur-3xl" />
        <span aria-hidden className="menu-orb pointer-events-none absolute -bottom-36 left-1/3 size-72 rounded-full bg-white/15 blur-3xl"
          style={{ "--orb-delay": "-7s" } as React.CSSProperties} />
        <span aria-hidden className="pointer-events-none absolute inset-0 opacity-25 [background-image:radial-gradient(rgb(255_255_255/0.55)_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(to_left,black,transparent_65%)]" />

        <div className="relative grid items-center gap-8 md:grid-cols-[auto_1fr]">
          <StatusRing counts={all.byStatus} total={all.total} label={t(all.total === 1 ? "asset" : "assets")} />

          <div className="grid gap-5">
            <div>
              <p className="text-xs font-semibold tracking-widest uppercase opacity-80">{t("All assets")}</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">{money(all.worth)}</p>
              <p className="text-sm opacity-80">{t("Total purchase value")} · {t("Everything the company owns, in one list.")}</p>
            </div>

            {/* One pill per status: opens the list filtered on it. */}
            <ul className="flex flex-wrap gap-2 text-sm">
              {STATUS_BARS.map((b, i) => (
                <li key={b.status} className="animate-fade-up" style={{ "--i": i + 2 } as React.CSSProperties}>
                  <Link href={`/assets?status=${b.status}`}
                    className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/20 backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white/25">
                    <span className="size-2.5 rounded-full ring-2 ring-white/70" style={{ background: b.hex }} aria-hidden />
                    {t(STATUS_LABELS[b.status])}
                    <span className="font-semibold tabular-nums">{all.byStatus[b.status]}</span>
                  </Link>
                </li>
              ))}
            </ul>

            {/* Search the whole register: a normal GET form, the list reads ?q= (components/assets/asset-list.tsx). */}
            <div className="flex flex-wrap items-center gap-3">
              <form action="/assets" role="search" className="relative min-w-60 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input name="q" placeholder={t("Search name, tag, old tag or serial")} aria-label={t("Search all assets")}
                  className="h-11 rounded-full border-0 bg-background pl-10 text-foreground shadow-lg dark:bg-background" />
              </form>
              <Link href="/assets"
                className="group inline-flex h-11 items-center gap-2 rounded-full bg-white/15 px-5 text-sm font-medium ring-1 ring-white/30 transition hover:bg-white hover:text-primary">
                {t("Open the full list")} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ---- 2. One card per section: 3 on the first row, 2 wider ones on the second (6-column grid) ---- */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
        {sections.map((s, index) => {
          const other = s.total - s.byStatus.available - s.byStatus.in_use;
          return (
            <div key={s.value} className={cn("animate-fade-up", index < 3 ? "lg:col-span-2" : "lg:col-span-3")}
              style={{ "--i": index + 3 } as React.CSSProperties}>
              <TiltCard href={`/assets/section/${s.slug}`} label={t("Open {name}", { name: t(s.label) })}
                className={cn("rounded-2xl bg-linear-to-br to-transparent p-5 hover:-translate-y-1", s.tint)}>
                {/* Clipped decoration layer (its own box, so the card keeps its 3D depth):
                    a big faint section icon and a light that sweeps across on hover. */}
                <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
                  <s.icon className="absolute -right-8 -bottom-8 size-44 opacity-[0.06] transition-transform duration-700 ease-out group-hover:-rotate-12 group-hover:scale-110" />
                  <span className="menu-shine absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-linear-to-r from-transparent via-white/40 to-transparent dark:via-white/10" />
                </span>

                <div className="relative flex h-full flex-col gap-4">
                  {/* translateZ lifts these layers above the card: that is the 3D depth. */}
                  <div className="flex items-start gap-3 [transform:translateZ(40px)]">
                    <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-2xl shadow-md transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6", s.tile)}>
                      <s.icon className="size-6" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold leading-tight">{t(s.label)}</h2>
                      <p className="mt-0.5 text-sm text-muted-foreground">{t(s.description)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-4xl font-semibold leading-none tracking-tight"><CountUp value={s.total} /></p>
                      <p className="mt-1 text-xs text-muted-foreground">{t(s.total === 1 ? "asset" : "assets")}</p>
                    </div>
                  </div>

                  {/* A few small pictures, overlapping like a hand of cards; on hover they fan out (--r = turn). */}
                  {s.photos.length > 0 && (
                    <div className="flex items-center py-1 [transform:translateZ(30px)]">
                      {s.photos.map((path, i) => (
                        // eslint-disable-next-line @next/next/no-img-element -- signed preview URL that expires
                        <img key={path} src={photoUrls.get(path)} alt="" loading="lazy"
                          style={{ "--r": `${(i - (s.photos.length - 1) / 2) * 7}deg` } as React.CSSProperties}
                          className="-ml-3 size-14 rounded-xl border-2 border-card photo-paper object-contain p-0.5 shadow-md transition-all duration-500 ease-out first:ml-0 group-hover:ml-1 group-hover:first:ml-0 group-hover:[transform:rotate(var(--r))_translateY(-4px)] motion-reduce:transition-none" />
                      ))}
                      {s.total > s.photos.length && (
                        <span className="-ml-3 flex h-14 min-w-14 items-center justify-center rounded-xl border-2 border-card bg-muted px-1.5 text-xs font-semibold text-muted-foreground shadow-md transition-all duration-500 group-hover:ml-1">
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
                    <div className="min-w-0 grid gap-1.5">
                      {/* The biggest categories as small pills. */}
                      <div className="flex flex-wrap gap-1">
                        {s.topCategories.map(([name, n]) => (
                          <span key={name} className="rounded-full bg-background/70 px-2 py-0.5 text-[11px] text-muted-foreground ring-1 ring-border">
                            {name} <b className="font-semibold text-foreground">{n}</b>
                          </span>
                        ))}
                      </div>
                      {s.total > 0 && <span className="text-xs text-muted-foreground">{t("worth {amount}", { amount: money(s.worth) })}</span>}
                    </div>
                    {/* The arrow sits in a circle that fills with the section colour on hover. */}
                    <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-background/80 text-foreground shadow-sm ring-1 ring-border transition-colors duration-300 group-hover:text-white group-hover:ring-transparent">
                      <span aria-hidden className={cn("absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100", s.tile)} />
                      <ArrowRight className="relative size-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </TiltCard>
            </div>
          );
        })}
      </div>

      {/* ---- 3. Recently added: a strip that scrolls by itself ---- */}
      {recent.length > 0 && (
        <section className="animate-fade-up grid gap-3" style={{ "--i": 9 } as React.CSSProperties} aria-label={t("Recently added")}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{t("Recently added")}</h2>
              <p className="text-sm text-muted-foreground">{t("The newest assets in the register. Point at the strip to stop it.")}</p>
            </div>
            <Link href="/assets" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              {t("Open the full list")} <ArrowRight className="size-4" />
            </Link>
          </div>
          {/* The items are there TWICE, so moving the track by half its width loops without a jump
              (.ribbon-track in globals.css). The copy is hidden from screen readers and the Tab key. */}
          <div className="menu-marquee overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent)]">
            <div className="ribbon-track py-3" style={{ "--speed": `${recent.length * 5}s` } as React.CSSProperties}>
              {[...recent, ...recent].map((a, i) => {
                const copy = i >= recent.length;
                return (
                  <Link key={`${a.id}-${i}`} href={`/assets/${a.id}`} aria-hidden={copy || undefined} tabIndex={copy ? -1 : undefined}
                    className="mr-4 grid w-48 shrink-0 gap-2 rounded-2xl border bg-card p-2.5 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg">
                    <AssetPicture photoUrl={recentPhotos.get(a.id)?.url} category={a.category.name} section={a.category.section}
                      className="h-28 rounded-xl" />
                    <div className="min-w-0 px-0.5">
                      <p className="truncate text-sm font-medium" title={a.name}>{a.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{a.asset_tag} · {a.category.name}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}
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

/**
 * A ring (doughnut) split into the status colours, with the total in the middle.
 * It is ONE div: a conic-gradient draws the coloured parts, a mask cuts out the
 * hole. When the page opens it "draws itself" round (CSS .menu-ring, globals.css).
 */
function StatusRing({ counts, total, label }: { counts: Record<string, number>; total: number; label: string }) {
  // Build "colour from% to%" stops, one per status with assets.
  let at = 0;
  const stops = STATUS_BARS.filter((b) => counts[b.status] > 0).map((b) => {
    const from = at;
    at += (counts[b.status] / total) * 100;
    return `${b.hex} ${from}% ${at}%`;
  });
  const gradient = total > 0 ? `conic-gradient(${stops.join(", ")})` : "conic-gradient(rgb(255 255 255 / 0.25) 0 100%)";
  return (
    <div className="relative mx-auto size-44 shrink-0" role="img"
      aria-label={STATUS_BARS.map((b) => `${STATUS_LABELS[b.status]} ${counts[b.status]}`).join(", ")}>
      {/* The faint track under the ring. */}
      <div className="absolute inset-0 rounded-full bg-white/15" />
      <div className="menu-ring absolute inset-0 rounded-full drop-shadow-md" style={{ background: gradient }} />
      {/* The hole: the company colour with the total. */}
      <div className="absolute inset-[18px] flex flex-col items-center justify-center rounded-full bg-primary shadow-inner ring-4 ring-white/10 dark:bg-card">
        <span className="text-4xl font-semibold leading-none tracking-tight"><CountUp value={total} /></span>
        <span className="mt-1 text-xs opacity-80">{label}</span>
      </div>
    </div>
  );
}
