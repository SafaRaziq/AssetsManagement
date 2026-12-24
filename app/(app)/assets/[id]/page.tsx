import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertCircle, ArrowUpCircle, CircleCheck, HandHelping, MapPinned, Pencil, Printer, QrCode, Recycle, ScanBarcode, Wrench } from "lucide-react";
import { deleteAsset } from "@/app/(app)/assets/actions";
import { BackLink } from "@/components/app/back-link";
import { ReturnAssetButton } from "@/components/asset-returns/return-button";
import { RequestAssetButton } from "@/components/asset-requests/request-button";
import { AssetPicture } from "@/components/assets/asset-picture";
import { MovementHistory } from "@/components/assets/movement-history";
import { AssetChangeHistory } from "@/components/audit/asset-change-history";
import { DisposalStatusBadge } from "@/components/disposals/status-badge";
import { MaintenanceTable } from "@/components/maintenance/maintenance-table";
import { StatusBadge } from "@/components/assets/status-badge";
import { DeleteButton } from "@/components/master-data/delete-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { displayPhotoUrls } from "@/lib/asset-pages";
import { whyNotRequestable } from "@/lib/asset-requests";
import { SECTIONS } from "@/lib/assets";
import { DISPOSAL_METHOD_LABELS, DISPOSAL_STATUS_LABELS, OPEN_DISPOSAL_STATUSES } from "@/lib/disposal";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { formatDate, formatDateTime, formatMoney, isExpired } from "@/lib/format";
import { buildLocationTree } from "@/lib/locations";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import type { TFunction } from "@/lib/i18n";
import type { Json } from "@/lib/types";

export const metadata = { title: "Asset" };

/**
 * One asset. URL: /assets/<asset id>
 * Everyone may open this page, but RLS only returns the asset to managers,
 * viewers, auditors and the staff member whose employee record holds it;
 * anyone else gets 404. Only managers see the Edit / Relocate buttons.
 */
export default async function AssetDetailPage({ params, searchParams }: PageProps<"/assets/[id]">) {
  const { id } = await params;
  const { notice } = await searchParams;
  const user = await requireUser();
  const { organization, role } = await requireOrg();
  const supabase = await createClient();
  const t = await getT(); // English / Malay (lib/i18n)

  const { data: asset } = await supabase
    .from("assets")
    .select("*, category:asset_categories(name, section), department:departments!assets_organization_id_department_id_fkey(name), held_department:departments!assets_assigned_department_fk(name), brand:brands(name), model:models(name), holder:employees(full_name, job_title, staff_no, user_id), creator:profiles!assets_created_by_fkey(full_name), editor:profiles!assets_updated_by_fkey(full_name)")
    .eq("organization_id", organization.id)
    .eq("id", id)
    .maybeSingle();
  if (!asset) notFound();

  const [{ data: definitions }, { data: locations }, { data: movements }, { data: maintenance }, { data: disposals }, { data: pendingRequest }, { data: pendingReturn }, photos] = await Promise.all([
    // All field definitions of the category (also inactive ones, for their labels).
    supabase.from("custom_field_definitions").select("field_key, label, field_type")
      .eq("category_id", asset.category_id).order("sort_order"),
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organization.id),
    // Relocation history, newest first (RLS: staff only see moves to themselves).
    supabase.from("asset_movements")
      .select("id, moved_at, reason, from_location_id, to_location_id, from_employee:employees!asset_movements_organization_id_from_employee_id_fkey(full_name), to_employee:employees!asset_movements_organization_id_to_employee_id_fkey(full_name), from_department:departments!asset_movements_from_department_fk(name), to_department:departments!asset_movements_to_department_fk(name), mover:profiles(full_name)")
      .eq("asset_id", asset.id)
      .order("moved_at", { ascending: false })
      .order("created_at", { ascending: false }),
    // Maintenance jobs, newest first (RLS: visible to everyone who can see the asset).
    supabase.from("maintenance_records")
      .select("id, type, status, title, description, vendor, cost, scheduled_date, started_on, completed_on, next_due_date, photos:maintenance_photos(count)")
      .eq("asset_id", asset.id)
      .order("created_at", { ascending: false }),
    // Disposal requests, newest first (RLS: managers, viewers and auditors; staff get none).
    supabase.from("disposal_requests")
      .select("id, status, method, created_at, disposed_on, requester:profiles!disposal_requests_requested_by_fkey(full_name)")
      .eq("asset_id", asset.id)
      .order("created_at", { ascending: false }),
    // A waiting asset request for this asset (RLS: managers, viewers, auditors, or my own).
    supabase.from("asset_requests").select("requested_by").eq("asset_id", asset.id).eq("status", "pending").maybeSingle(),
    // A waiting return of this asset (RLS: my own, or managers, viewers, auditors).
    supabase.from("asset_returns").select("id").eq("asset_id", asset.id).eq("status", "pending").maybeSingle(),
    // Own photo, else a photo of another asset of the same model.
    displayPhotoUrls([asset.id]),
  ]);

  const tree = buildLocationTree(locations ?? []);
  const pathOf = new Map(tree.map((l) => [l.id, l.path]));
  const locationPath = asset.location_id ? pathOf.get(asset.location_id) : undefined;
  const section = asset.category ? SECTIONS.find((sec) => sec.value === asset.category!.section) : undefined;
  const photo = photos.get(asset.id);
  const money = (n: number | null) => formatMoney(n, organization.currency);
  const isManager = can(role, "manageAssets");
  const seesAll = can(role, "viewAllAssets");
  // "Request this asset": for everyone except the person who already holds it.
  // null = it can be requested; otherwise the reason shown in the "Not available" pop-up.
  const heldByMe = asset.holder?.user_id === user.id;
  const requestBlocked = whyNotRequestable(asset, pendingRequest ? { mine: pendingRequest.requested_by === user.id } : null);
  // An open (pending / approved) disposal request blocks a second one.
  const openDisposal = (disposals ?? []).find((d) => OPEN_DISPOSAL_STATUSES.includes(d.status));
  /** Print page for this asset's sticker (QR label or serial number barcode). */
  const labelHref = (type: "qr" | "serial") => `/print/labels?ids=${asset.id}&type=${type}`;

  // Custom field values as "label: value" rows, in the category's field order.
  const values = (asset.custom_fields ?? {}) as Record<string, Json>;
  const known = new Set((definitions ?? []).map((d) => d.field_key));
  const customRows = [
    ...(definitions ?? []).filter((d) => d.field_key in values).map((d) => ({
      label: t(d.label),
      value: showValue(values[d.field_key], d.field_type, t),
    })),
    // Values whose field definition was deleted: still shown, with the raw key.
    ...Object.keys(values).filter((k) => !known.has(k)).map((k) => ({ label: k, value: showValue(values[k], undefined, t) })),
  ];

  return (
    <div className="grid max-w-5xl gap-6">
      <BackLink href={seesAll && section ? `/assets/section/${section.slug}` : "/assets"}>{t(seesAll && section ? section.label : seesAll ? "All assets" : "My assets")}</BackLink>

      {notice === "created" && isManager && (
        <Alert>
          <CircleCheck />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{t("Asset saved as")} <b className="font-mono">{asset.asset_tag}</b>. {t("Stick a label on it now?")}</span>
            <span className="flex gap-2">
              <Button size="sm" asChild><Link href={labelHref("qr")}><QrCode /> {t("Print QR label")}</Link></Button>
              <Button size="sm" variant="outline" asChild>
                <Link href={labelHref("serial")}><ScanBarcode /> {t("Print serial sticker")}</Link>
              </Button>
            </span>
          </AlertDescription>
        </Alert>
      )}
      {notice === "assign-failed" && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{t("The asset was saved, but it could not be assigned. Use Relocate to try again.")}</AlertDescription>
        </Alert>
      )}
      {notice === "photo-failed" && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{t("The asset was saved, but the photo could not be uploaded. Try again with Edit.")}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-sm text-muted-foreground">
            {asset.asset_tag}{asset.old_tag && <> · {asset.old_tag}</>}
          </p>
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold">
            {asset.name} <StatusBadge status={asset.status} />
            {asset.requestable && asset.status !== "disposed" && (
              <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                <HandHelping className="size-3.5" /> {t("Open for requests")}
              </span>
            )}
          </h1>
          <p className="text-muted-foreground">
            {[section && t(section.label), asset.category?.name, [asset.brand?.name, asset.model?.name].filter(Boolean).join(" ")]
              .filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {/* Managers only see it on assets that are open for requests (they hand out the others directly). */}
          {!heldByMe && asset.status !== "disposed" && (!isManager || asset.requestable) && (
            <RequestAssetButton asset={asset} blockedReason={requestBlocked} size="default" label={t("Request this asset")}
              className={requestBlocked ? "text-muted-foreground" : undefined} />
          )}
          {/* The holder can send it back to HQ (needs repair, upgrade, no longer needed...). */}
          {heldByMe && (asset.status === "in_use" || asset.status === "damaged") && (
            <ReturnAssetButton asset={asset} waiting={!!pendingReturn} size="default" />
          )}
          {/* Replacement part / upgrade (forms ARIF, AURF): the holder, or ICT for them. Upgrades only for IT assets. */}
          {asset.holder && asset.status !== "disposed" && (heldByMe || can(role, "reviewAssetRequests")) && (
            <>
              <Button variant="outline" asChild>
                <Link href={`/item-requests/new?kind=replacement&asset=${asset.id}`}><Wrench /> {t("Replacement item")}</Link>
              </Button>
              {section?.value === "it" && (
                <Button variant="outline" asChild>
                  <Link href={`/item-requests/new?kind=upgrade&asset=${asset.id}`}><ArrowUpCircle /> {t("Upgrade")}</Link>
                </Button>
              )}
            </>
          )}
          {isManager && section && asset.status !== "disposed" && (
            <Button variant="outline" asChild>
              <Link href={`/assets/section/${section.slug}/relocate?asset=${asset.id}`}><MapPinned /> {t("Relocate")}</Link>
            </Button>
          )}
          {isManager && (
            <Button variant="outline" asChild><Link href={labelHref("qr")}><Printer /> {t("Print label")}</Link></Button>
          )}
          {isManager && (
            <Button asChild><Link href={`/assets/${asset.id}/edit`}><Pencil /> {t("Edit")}</Link></Button>
          )}
          {isManager && asset.status !== "disposed" && !openDisposal && (
            <Button variant="outline" asChild>
              <Link href={`/disposals/new?asset=${asset.id}`}><Recycle /> {t("Request disposal")}</Link>
            </Button>
          )}
          {can(role, "deleteAssets") && (
            <DeleteButton action={deleteAsset.bind(null, asset.id)}
              confirmMessage={t('Delete {tag} "{name}"? Only do this for records created by mistake.', { tag: asset.asset_tag, name: asset.name })} />
          )}
        </div>
      </div>

      {openDisposal && (
        <Alert>
          <Recycle />
          <AlertDescription>
            <span>
              {t("A disposal request for this asset is")} <b>{t(DISPOSAL_STATUS_LABELS[openDisposal.status]).toLowerCase()}</b>{" "}
              ({t(DISPOSAL_METHOD_LABELS[openDisposal.method]).toLowerCase()}, {t("asked by {name}", { name: openDisposal.requester?.full_name ?? "—" })}).{" "}
              <Link href={`/disposals/${openDisposal.id}`} className="font-medium underline">{t("Open the request")}</Link>
            </span>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Card className="h-fit w-full max-w-xs overflow-hidden py-0 lg:max-w-none">
          {photo?.own ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed URL that expires; no image optimizer needed
            <img src={photo.url} alt={asset.name} className="aspect-square w-full object-cover" />
          ) : (
            // No photo of its own: the photo of the same model (labelled), or the category's icon.
            <div className="relative">
              <AssetPicture photoUrl={photo?.url} category={asset.category?.name} section={asset.category?.section}
                className="aspect-square rounded-none p-4" iconClassName="size-20" />
              {photo && (
                <span className="absolute bottom-2 left-2 rounded-md bg-background/85 px-2 py-0.5 text-xs text-muted-foreground">
                  {t("Photo of the same model")}
                </span>
              )}
            </div>
          )}
        </Card>

        <div className="grid gap-6">
          <Card>
            <CardHeader><CardTitle>{t("Details")}</CardTitle></CardHeader>
            <CardContent>
              <Facts rows={[
                // Held by a person, a whole department (shared asset), or nobody (a spare).
                [t("Held by"), asset.holder
                  ? [asset.holder.full_name, asset.holder.job_title].filter(Boolean).join(" — ")
                  : asset.held_department ? t("{name} (shared)", { name: asset.held_department.name }) : t("Nobody (in store)")],
                [t("Location"), locationPath],
                [t("Department"), asset.department?.name],
                [t("Brand / model"), [asset.brand?.name, asset.model?.name].filter(Boolean).join(" ")],
                [t("Serial number"), asset.serial_number],
                [t("Old / company tag"), asset.old_tag],
                [t("Notes"), asset.notes],
              ]} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{t("Purchase & warranty")}</CardTitle></CardHeader>
            <CardContent>
              <Facts rows={[
                [t("Purchase date"), formatDate(asset.purchase_date)],
                [t("Purchase cost"), money(asset.purchase_cost)],
                [t("Supplier"), asset.supplier],
                [t("Warranty expiry"), asset.warranty_expiry
                  ? `${formatDate(asset.warranty_expiry)}${isExpired(asset.warranty_expiry) ? ` (${t("expired")})` : ""}`
                  : null],
              ]} />
            </CardContent>
          </Card>

          {customRows.length > 0 && (
            <Card>
              <CardHeader><CardTitle>{t("Details for {name}", { name: asset.category?.name ?? "" })}</CardTitle></CardHeader>
              <CardContent><Facts rows={customRows.map((r) => [r.label, r.value])} /></CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* History tables use the FULL width (in the narrow right column their
          columns were squeezed and the text overlapped). */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>{t("Maintenance")}</CardTitle>
          {isManager && asset.status !== "disposed" && (
            <Button size="sm" variant="outline" asChild>
              <Link href={`/maintenance/new?asset=${asset.id}`}><Wrench /> {t("Add maintenance")}</Link>
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <MaintenanceTable records={maintenance ?? []} currency={organization.currency}
            canEdit={isManager} canDelete={can(role, "deleteAssets")} />
        </CardContent>
      </Card>

      {can(role, "viewAssetHistory") && (
        <Card>
          <CardHeader><CardTitle>{t("Relocation history")}</CardTitle></CardHeader>
          <CardContent>
            <MovementHistory movements={movements ?? []} locationPath={pathOf} />
          </CardContent>
        </Card>
      )}

      {(disposals?.length ?? 0) > 0 && (
        <Card>
          <CardHeader><CardTitle>{t("Disposal")}</CardTitle></CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm">
              {disposals!.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link href={`/disposals/${d.id}`} className="hover:underline">
                    {formatDate(d.created_at)} · {t(DISPOSAL_METHOD_LABELS[d.method])}
                  </Link>
                  <DisposalStatusBadge status={d.status} />
                  {d.disposed_on && <span className="text-muted-foreground">{t("disposed on {date}", { date: formatDate(d.disposed_on) })}</span>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Audit log lines about this asset: Administrators and Auditors only. */}
      {can(role, "viewAuditLog") && <AssetChangeHistory assetId={asset.id} />}

      <p className="text-xs text-muted-foreground">
        {t("Created {date}", { date: formatDateTime(asset.created_at) })}
        {asset.creator?.full_name && ` ${t("by {name}", { name: asset.creator.full_name })}`} · {t("Last changed {date}", { date: formatDateTime(asset.updated_at) })}
        {asset.editor?.full_name && ` ${t("by {name}", { name: asset.editor.full_name })}`}
      </p>
    </div>
  );
}

/** A simple two-column list of "label: value"; empty values show as a dash. */
function Facts({ rows }: { rows: [string, string | null | undefined][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="min-w-0 text-sm break-words whitespace-pre-wrap">{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Turn a stored custom field value into text. */
function showValue(value: Json | undefined, type: string | undefined, t: TFunction): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? t("Yes") : t("No");
  if (type === "date" && typeof value === "string") return formatDate(value);
  return String(value);
}
