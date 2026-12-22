import Link from "next/link";
import { notFound } from "next/navigation";
import { Camera, CheckCircle2, Pencil } from "lucide-react";
import { BackLink } from "@/components/app/back-link";
import { AssetPicture } from "@/components/assets/asset-picture";
import { MaintenancePhotos, type JobPhoto } from "@/components/maintenance/maintenance-photos";
import { MaintenanceStatusBadge } from "@/components/maintenance/maintenance-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { displayPhotoUrls, signedPhotoUrls } from "@/lib/asset-pages";
import type { AssetSection } from "@/lib/assets";
import { formatDate, formatMoney } from "@/lib/format";
import { MAINTENANCE_TYPE_LABELS, PHOTO_STAGE_INFO, PHOTO_STAGES, stageForStatus } from "@/lib/maintenance";
import { getT } from "@/lib/i18n/server";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { cn, isUuid } from "@/lib/utils";

export const metadata = { title: "Maintenance job" };

/**
 * One maintenance job with its photos: Before / During / After.
 * URL: /maintenance/<id>  (?back=list = the Back link goes to the Maintenance page,
 * ?saved=1 = just saved: show "add photos" tip).
 *
 * Who sees this page: everyone who can see the job (RLS on maintenance_records):
 * Administrator, ICT Officer, Management / Viewer, Auditor, and Staff for the
 * assets they hold. Adding / moving photos: Administrator and ICT Officer.
 * Deleting: ICT Officer while the job is open, Administrator always (the
 * database checks this again, see migration 20261221090000_maintenance_photos).
 */
export default async function MaintenanceJobPage({ params, searchParams }: PageProps<"/maintenance/[id]">) {
  const { id } = await params;
  const query = await searchParams;
  const t = await getT();
  if (!isUuid(id)) notFound();
  const { organization, role } = await requireOrg();
  const supabase = await createClient();

  const [{ data: job }, { data: photoRows }] = await Promise.all([
    supabase.from("maintenance_records")
      .select("id, type, status, title, description, vendor, cost, scheduled_date, started_on, completed_on, next_due_date, asset:assets(id, asset_tag, name, category:asset_categories(name, section))")
      .eq("organization_id", organization.id).eq("id", id).maybeSingle(),
    supabase.from("maintenance_photos")
      .select("id, stage, path, created_at, uploader:profiles(full_name)")
      .eq("maintenance_id", id).order("created_at"),
  ]);
  if (!job || !job.asset) notFound();

  // Private bucket: the browser gets short-lived signed links.
  const [urls, assetPhotos] = await Promise.all([
    signedPhotoUrls((photoRows ?? []).map((p) => p.path)),
    displayPhotoUrls([job.asset.id], "thumb"),
  ]);
  const photos: JobPhoto[] = (photoRows ?? []).flatMap((p) => {
    const url = urls.get(p.path);
    return url ? [{ id: p.id, stage: p.stage, url, createdAt: p.created_at, uploadedBy: p.uploader?.full_name ?? null }] : [];
  });

  const isManager = can(role, "manageAssets");
  const isOpen = job.status === "scheduled" || job.status === "in_progress";
  const canDelete = role === "admin" || (isManager && isOpen);
  const currentStage = stageForStatus(job.status);
  const backToList = query.back === "list";
  const counts = Object.fromEntries(PHOTO_STAGES.map((s) => [s, photos.filter((p) => p.stage === s).length]));

  return (
    <div className="grid gap-6">
      <BackLink href={backToList ? "/maintenance" : `/assets/${job.asset.id}`}>
        {t(backToList ? "Maintenance" : "Back to asset")}
      </BackLink>

      {query.saved && (
        <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          <CheckCircle2 className="size-4 shrink-0" />
          {t("Saved.")}{isManager && <> {t("Now add photos of the work: {stage} fits this job best.", { stage: t(PHOTO_STAGE_INFO[currentStage].label) })}</>}
        </div>
      )}

      {/* ---- The job ---- */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <AssetPicture photoUrl={assetPhotos.get(job.asset.id)?.url} category={job.asset.category?.name}
            section={job.asset.category?.section as AssetSection | undefined}
            className="size-16 shrink-0 rounded-xl p-1" iconClassName="size-7" />
          <div>
            <p className="text-sm text-muted-foreground">{t(MAINTENANCE_TYPE_LABELS[job.type])}</p>
            <h1 className="text-2xl font-semibold">{job.title}</h1>
            <Link href={`/assets/${job.asset.id}`} className="text-sm text-primary hover:underline">
              <span className="font-mono">{job.asset.asset_tag}</span> · {job.asset.name}
            </Link>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <MaintenanceStatusBadge status={job.status} />
          {isManager && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/maintenance/${job.id}/edit${backToList ? "?back=list" : ""}`}><Pencil /> {t("Edit job")}</Link>
            </Button>
          )}
        </div>
      </div>

      {/* ---- Progress: Before → During → After, with the number of photos ---- */}
      <ol className="grid grid-cols-3 gap-2" aria-label={t("Photo stages")}>
        {PHOTO_STAGES.map((stage, i) => {
          const reached = PHOTO_STAGES.indexOf(currentStage) >= i && job.status !== "cancelled";
          return (
            <li key={stage} className={cn("flex items-center gap-2 rounded-lg border px-2 py-2 text-sm sm:px-3",
              reached ? "border-primary/40 bg-primary/5" : "text-muted-foreground")}>
              <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                reached ? "bg-primary text-primary-foreground" : "bg-muted")}>{i + 1}</span>
              <span className="font-medium">{t(PHOTO_STAGE_INFO[stage].label)}</span>
              {/* The photo count: hidden on phones, where there is no room next to the name. */}
              <span className="ml-auto hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
                <Camera className="size-3.5" /> {counts[stage]}
              </span>
            </li>
          );
        })}
      </ol>

      <MaintenancePhotos jobId={job.id} photos={photos} currentStage={currentStage}
        canUpload={isManager} canDelete={canDelete} />

      {/* ---- Details ---- */}
      <Card>
        <CardHeader>
          <CardTitle>{t("Job details")}</CardTitle>
          {job.description && <CardDescription className="whitespace-pre-line">{job.description}</CardDescription>}
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            {[
              ["Vendor", job.vendor ?? "—"],
              ["Cost", job.cost === null ? "—" : formatMoney(job.cost, organization.currency)],
              ["Planned", formatDate(job.scheduled_date)],
              ["Started", formatDate(job.started_on)],
              ["Completed", formatDate(job.completed_on)],
              ["Next service due", formatDate(job.next_due_date)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{t(label)}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
