import Link from "next/link";
import { ChevronRight, FileSignature, IdCard } from "lucide-react";
import { AvailableAssets } from "@/components/asset-requests/available-assets";
import { AssetRequestStatusBadge, CancelRequestButton, ReviewButtons } from "@/components/asset-requests/request-actions";
import { CancelReturnButton, ReturnStatusBadge, ReviewReturnButtons } from "@/components/asset-returns/return-actions";
import { ReturnAssetButton } from "@/components/asset-returns/return-button";
import { StatusBadge } from "@/components/assets/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { signedPhotoUrls } from "@/lib/asset-pages";
import type { RequestableAsset } from "@/lib/asset-requests";
import { DEFAULT_RETURN_ROOM, RETURN_REASON_LABELS } from "@/lib/asset-returns";
import type { TFunction } from "@/lib/i18n";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Asset requests" };

/**
 * Asset requests. URL: /asset-requests — everyone in the company may open it.
 * Kept short on purpose: each block only appears when it has something to show.
 *
 *   1. Waiting for approval (Administrator / ICT Officer, only when there are any)
 *   2. Available: picture cards of what can be requested (requestable_assets());
 *      the details are in the pop-up that opens with "Request"
 *   3. My requests (only when I asked for something; my_asset_requests())
 *   4. History, folded away (roles that see all requests)
 *
 * Asset returns (2026-12-23) live on the same page:
 *   - Returns waiting (Administrator / ICT Officer): Received (choose the room) or Reject
 *   - My assets: what I hold, each with a "Return" button
 *   - My returns: what I sent back and the answer
 */
export default async function AssetRequestsPage() {
  const user = await requireUser();
  const t = await getT();
  const { organization, role } = await requireOrg();
  const canReview = can(role, "reviewAssetRequests");
  const seesAll = canReview || can(role, "viewAllAssets");

  const supabase = await createClient();
  const [{ data: available }, { data: mine }, { data: myRecord }, { data: all }] = await Promise.all([
    supabase.rpc("requestable_assets"),
    supabase.rpc("my_asset_requests"),
    supabase.from("employees").select("id").eq("organization_id", organization.id).eq("user_id", user.id)
      .eq("is_active", true).maybeSingle(),
    // Everybody's requests: only for the roles that may see them all (RLS checks it too).
    seesAll
      ? supabase.from("asset_requests")
          .select("id, status, reason, review_notes, created_at, reviewed_at, requested_by, asset:assets(id, asset_tag, name), employee:employees(full_name, staff_no), reviewer:profiles!asset_requests_reviewed_by_fkey(full_name)")
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [] }),
  ]);

  // ---- Asset returns ----
  const [{ data: held }, { data: myReturnRows }, { data: allReturns }, { data: roomRows }] = await Promise.all([
    // What I hold (Staff may read the assets assigned to them).
    myRecord
      ? supabase.from("assets").select("id, asset_tag, name, status")
          .eq("organization_id", organization.id).eq("assigned_employee_id", myRecord.id).neq("status", "disposed")
          .order("asset_tag")
      : Promise.resolve({ data: [] }),
    supabase.rpc("my_asset_returns"),
    seesAll
      ? supabase.from("asset_returns")
          .select("id, status, reason, details, review_notes, created_at, requested_by, asset:assets(id, asset_tag, name), employee:employees(full_name), reviewer:profiles!asset_returns_reviewed_by_fkey(full_name)")
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [] }),
    // Rooms for "Where is it kept now?" (only those who confirm returns need them).
    canReview
      ? supabase.from("locations").select("id, name").eq("organization_id", organization.id).eq("is_active", true).order("name")
      : Promise.resolve({ data: [] }),
  ]);
  const myReturns = myReturnRows ?? [];
  const returns = allReturns ?? [];
  const returnsWaiting = returns.filter((r) => r.status === "pending");
  const returnsDecided = returns.filter((r) => r.status !== "pending").slice(0, 30);
  // An asset I already asked to return shows "Waiting for ICT" instead of the button.
  const returnPending = new Set(myReturns.filter((r) => r.status === "pending").map((r) => r.asset_id));
  const rooms = roomRows ?? [];
  const defaultRoom = rooms.find((r) => r.name === DEFAULT_RETURN_ROOM)?.id;

  // Photos are private files: make short-lived links for the ones that exist.
  const photos = await signedPhotoUrls((available ?? []).map((a) => a.photo_path), "thumb");
  const assets: RequestableAsset[] = (available ?? []).map((a) => ({
    ...a,
    specs: (a.specs ?? {}) as Record<string, unknown>,
    photo_url: a.photo_path ? photos.get(a.photo_path) ?? null : null,
  }));
  const requests = all ?? [];
  const waiting = requests.filter((r) => r.status === "pending");
  const decided = requests.filter((r) => r.status !== "pending").slice(0, 30);
  const myRequests = mine ?? [];

  return (
    <div className="grid max-w-6xl gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("Asset requests")}</h1>
        <p className="text-sm text-muted-foreground">{t("Pick what you need, or return what you hold. The ICT team approves it.")}</p>
      </div>

      {!myRecord && (
        <Alert>
          <IdCard />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{t("You need a staff record before you can request.")}</span>
            <Button size="sm" variant="outline" asChild><Link href="/settings/profile">{t("Register me as staff")}</Link></Button>
          </AlertDescription>
        </Alert>
      )}

      {canReview && waiting.length > 0 && (
        <Card className="border-amber-500/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {t("Waiting for approval")}
              <span className="rounded-full bg-amber-500/15 px-2 text-sm text-amber-700 dark:text-amber-300">{waiting.length}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid divide-y">
            {waiting.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate">
                    <span className="font-medium">{r.employee?.full_name}</span>
                    <span className="text-muted-foreground"> {t("wants")} </span>
                    <Link href={`/assets/${r.asset?.id}`} className="font-medium hover:underline">{r.asset?.name}</Link>
                  </p>
                  <p className="truncate text-xs text-muted-foreground" title={r.reason}>
                    {r.asset?.asset_tag} · {formatDate(r.created_at)} · “{r.reason}”
                  </p>
                </div>
                <FormLink requestId={r.id} t={t} />
                {r.requested_by === user.id ? (
                  <CancelRequestButton requestId={r.id} />
                ) : (
                  <ReviewButtons requestId={r.id} who={r.employee?.full_name ?? t("this person")}
                    asset={r.asset?.asset_tag ?? t("the asset")} />
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {canReview && returnsWaiting.length > 0 && (
        <Card className="border-amber-500/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {t("Returns waiting")}
              <span className="rounded-full bg-amber-500/15 px-2 text-sm text-amber-700 dark:text-amber-300">{returnsWaiting.length}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid divide-y">
            {returnsWaiting.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate">
                    <span className="font-medium">{r.employee?.full_name}</span>
                    <span className="text-muted-foreground"> {t("returns")} </span>
                    <Link href={`/assets/${r.asset?.id}`} className="font-medium hover:underline">{r.asset?.name}</Link>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.asset?.asset_tag} · {formatDate(r.created_at)} · {t(RETURN_REASON_LABELS[r.reason])}
                    {r.details && <> · “{r.details}”</>}
                  </p>
                </div>
                {r.requested_by === user.id ? (
                  <CancelReturnButton returnId={r.id} />
                ) : (
                  <ReviewReturnButtons returnId={r.id} who={r.employee?.full_name ?? t("this person")}
                    asset={r.asset?.asset_tag ?? t("the asset")} rooms={rooms} defaultRoom={defaultRoom} />
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <section className="grid gap-4">
        <h2 className="text-lg font-semibold">{t("Available")}</h2>
        <AvailableAssets assets={assets} />
      </section>

      {(held ?? []).length > 0 && (
        <section className="grid gap-3">
          <div>
            <h2 className="text-lg font-semibold">{t("My assets")}</h2>
            <p className="text-sm text-muted-foreground">{t("Need a repair, an upgrade, or no longer need it? Return it to HQ.")}</p>
          </div>
          <div className="grid divide-y rounded-xl border bg-card/70">
            {(held ?? []).map((a) => (
              <div key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <Link href={`/assets/${a.id}`} className="font-medium hover:underline">{a.name}</Link>
                  <p className="font-mono text-xs text-muted-foreground">{a.asset_tag}</p>
                </div>
                <StatusBadge status={a.status} />
                {(a.status === "in_use" || a.status === "damaged" || returnPending.has(a.id)) && (
                  <ReturnAssetButton asset={a} waiting={returnPending.has(a.id)} />
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {myRequests.length > 0 && (
        <section className="grid gap-3">
          <h2 className="text-lg font-semibold">{t("My requests")}</h2>
          <div className="grid divide-y rounded-xl border bg-card/70">
            {myRequests.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  {/* Approved = it is mine now, so I may open its page. */}
                  {r.status === "approved"
                    ? <Link href={`/assets/${r.asset_id}`} className="font-medium hover:underline">{r.asset_name}</Link>
                    : <p className="truncate font-medium">{r.asset_name}</p>}
                  <p className="truncate text-xs text-muted-foreground">
                    {r.asset_tag} · {formatDate(r.created_at)}{r.review_notes && <> · “{r.review_notes}”</>}
                  </p>
                </div>
                <AssetRequestStatusBadge status={r.status} />
                {/* The form is only useful while the request is waiting or was approved. */}
                {(r.status === "pending" || r.status === "approved") && <FormLink requestId={r.id} t={t} />}
                {r.status === "pending" && <CancelRequestButton requestId={r.id} />}
              </div>
            ))}
          </div>
        </section>
      )}

      {myReturns.length > 0 && (
        <section className="grid gap-3">
          <h2 className="text-lg font-semibold">{t("My returns")}</h2>
          <div className="grid divide-y rounded-xl border bg-card/70">
            {myReturns.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.asset_name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.asset_tag} · {formatDate(r.created_at)} · {t(RETURN_REASON_LABELS[r.reason])}
                    {r.review_notes && <> · “{r.review_notes}”</>}
                  </p>
                </div>
                <ReturnStatusBadge status={r.status} />
                {r.status === "pending" && <CancelReturnButton returnId={r.id} />}
              </div>
            ))}
          </div>
        </section>
      )}

      {seesAll && decided.length > 0 && (
        // Folded away by default: open it with a click.
        <details className="group rounded-xl border bg-card/70">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium">
            <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
            {t("History")} <span className="text-sm font-normal text-muted-foreground">({decided.length})</span>
          </summary>
          <div className="grid divide-y border-t">
            {decided.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <span className="font-medium">{r.employee?.full_name}</span>
                  <span className="text-muted-foreground"> · </span>
                  <Link href={`/assets/${r.asset?.id}`} className="hover:underline">{r.asset?.name}</Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.asset?.asset_tag} · {formatDate(r.created_at)}
                    {r.reviewer?.full_name && <> · {t("by {name}", { name: r.reviewer.full_name })}</>}
                    {r.review_notes && <> · “{r.review_notes}”</>}
                  </p>
                </div>
                <AssetRequestStatusBadge status={r.status} />
              </div>
            ))}
          </div>
        </details>
      )}

      {seesAll && returnsDecided.length > 0 && (
        <details className="group rounded-xl border bg-card/70">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium">
            <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
            {t("Return history")} <span className="text-sm font-normal text-muted-foreground">({returnsDecided.length})</span>
          </summary>
          <div className="grid divide-y border-t">
            {returnsDecided.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <span className="font-medium">{r.employee?.full_name}</span>
                  <span className="text-muted-foreground"> · </span>
                  <Link href={`/assets/${r.asset?.id}`} className="hover:underline">{r.asset?.name}</Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.asset?.asset_tag} · {formatDate(r.created_at)} · {t(RETURN_REASON_LABELS[r.reason])}
                    {r.reviewer?.full_name && <> · {t("by {name}", { name: r.reviewer.full_name })}</>}
                    {r.review_notes && <> · “{r.review_notes}”</>}
                  </p>
                </div>
                <ReturnStatusBadge status={r.status} />
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

/** "Undertaking form": the printable form of a request, in a new tab. */
function FormLink({ requestId, t }: { requestId: string; t: TFunction }) {
  return (
    <Button size="sm" variant="outline" asChild>
      <a href={`/print/undertaking/${requestId}`} target="_blank" rel="noopener" title={t("Print, sign and hand in")}>
        <FileSignature /> {t("Undertaking form")}
      </a>
    </Button>
  );
}
