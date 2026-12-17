import Link from "next/link";
import { IdCard } from "lucide-react";
import { AvailableAssets } from "@/components/asset-requests/available-assets";
import { AssetRequestStatusBadge, CancelRequestButton, ReviewButtons } from "@/components/asset-requests/request-actions";
import { StatTile } from "@/components/app/stat-tile";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { RequestableAsset } from "@/lib/asset-requests";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Asset requests" };

/**
 * Asset requests. URL: /asset-requests
 * Everyone in the company may open it.
 *
 *   1. (Administrator / ICT Officer) Waiting for approval: Approve / Reject.
 *   2. Available to request: assets with the "Open for asset requests" tick that
 *      are in the store (requestable_assets() in the database), as cards.
 *   3. My requests: what I asked for and the answers (my_asset_requests()).
 *   4. (Administrator / ICT Officer / Management / Auditor) Recent decisions.
 */
export default async function AssetRequestsPage() {
  const user = await requireUser();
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

  const assets = (available ?? []) as RequestableAsset[];
  const requests = all ?? [];
  const waiting = requests.filter((r) => r.status === "pending");
  const decided = requests.filter((r) => r.status !== "pending").slice(0, 30);
  const myRequests = mine ?? [];

  return (
    <div className="grid max-w-6xl gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Asset requests</h1>
        <p className="text-muted-foreground">
          Ask for an asset that the ICT team has opened for requests. An Administrator or ICT Officer approves it,
          and the asset is then assigned to you.
        </p>
      </div>

      {!myRecord && (
        <Alert>
          <IdCard />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>To request an asset you need a staff record (the asset is assigned to it).</span>
            <Button size="sm" variant="outline" asChild><Link href="/settings/profile">Register me as staff</Link></Button>
          </AlertDescription>
        </Alert>
      )}

      {seesAll && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatTile label="Waiting for approval" value={String(waiting.length)} note="Administrator or ICT Officer decides" />
          <StatTile label="Can be requested now" value={String(assets.length)} note="Open for requests and in the store" />
          <StatTile label="Approved this month" value={String(requests.filter((r) =>
            r.status === "approved" && r.reviewed_at?.slice(0, 7) === new Date().toISOString().slice(0, 7)).length)}
            note="Assets handed out through a request" />
        </div>
      )}

      {canReview && (
        <Card>
          <CardHeader>
            <CardTitle>Waiting for approval ({waiting.length})</CardTitle>
            <CardDescription>
              Approve to assign the asset to the person at once (it appears in the asset&apos;s relocation history).
              You cannot decide on your own request.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {waiting.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">No requests are waiting.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Requested</TableHead>
                    <TableHead>Asset</TableHead>
                    <TableHead>By</TableHead>
                    <TableHead className="hidden md:table-cell">Reason</TableHead>
                    <TableHead className="text-right">Decision</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {waiting.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap">{formatDate(r.created_at)}</TableCell>
                      <TableCell>
                        <Link href={`/assets/${r.asset?.id}`} className="hover:underline">
                          <span className="font-mono text-xs text-muted-foreground">{r.asset?.asset_tag}</span>{" "}
                          <span className="font-medium">{r.asset?.name}</span>
                        </Link>
                      </TableCell>
                      <TableCell>
                        {r.employee?.full_name}
                        {r.employee?.staff_no && <div className="font-mono text-xs text-muted-foreground">{r.employee.staff_no}</div>}
                      </TableCell>
                      <TableCell className="hidden max-w-xs whitespace-normal text-muted-foreground md:table-cell">{r.reason}</TableCell>
                      <TableCell className="text-right">
                        {r.requested_by === user.id ? (
                          <div className="flex flex-col items-end gap-1">
                            <span className="text-xs text-muted-foreground">Your own request</span>
                            <CancelRequestButton requestId={r.id} />
                          </div>
                        ) : (
                          <ReviewButtons requestId={r.id} who={r.employee?.full_name ?? "this person"}
                            asset={`${r.asset?.asset_tag ?? "the asset"}`} />
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Available to request ({assets.length})</CardTitle>
          <CardDescription>
            Only assets that are in the store and opened for requests by the ICT team are listed here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AvailableAssets assets={assets} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>My requests</CardTitle>
          <CardDescription>You also get a notification when a request is approved or rejected.</CardDescription>
        </CardHeader>
        <CardContent>
          {myRequests.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">You have not requested anything yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Requested</TableHead>
                  <TableHead>Asset</TableHead>
                  <TableHead className="hidden md:table-cell">Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {myRequests.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">{formatDate(r.created_at)}</TableCell>
                    <TableCell>
                      <span className="font-mono text-xs text-muted-foreground">{r.asset_tag}</span>{" "}
                      {/* Approved = it is mine now, so I may open its page. */}
                      {r.status === "approved"
                        ? <Link href={`/assets/${r.asset_id}`} className="font-medium hover:underline">{r.asset_name}</Link>
                        : <span className="font-medium">{r.asset_name}</span>}
                    </TableCell>
                    <TableCell className="hidden max-w-xs whitespace-normal text-muted-foreground md:table-cell">{r.reason}</TableCell>
                    <TableCell className="whitespace-normal">
                      <AssetRequestStatusBadge status={r.status} />
                      {r.review_notes && <div className="mt-1 max-w-xs text-xs text-muted-foreground">“{r.review_notes}”</div>}
                    </TableCell>
                    <TableCell className="text-right">
                      {r.status === "pending" && <CancelRequestButton requestId={r.id} />}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {seesAll && (
        <Card>
          <CardHeader>
            <CardTitle>Recent decisions</CardTitle>
            <CardDescription>The last 30 requests that were approved, rejected or cancelled.</CardDescription>
          </CardHeader>
          <CardContent>
            {decided.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Nothing yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Requested</TableHead>
                    <TableHead>Asset</TableHead>
                    <TableHead>By</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="hidden md:table-cell">Decided by</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {decided.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap">{formatDate(r.created_at)}</TableCell>
                      <TableCell>
                        <Link href={`/assets/${r.asset?.id}`} className="hover:underline">
                          <span className="font-mono text-xs text-muted-foreground">{r.asset?.asset_tag}</span>{" "}
                          <span className="font-medium">{r.asset?.name}</span>
                        </Link>
                      </TableCell>
                      <TableCell>{r.employee?.full_name}</TableCell>
                      <TableCell className="whitespace-normal">
                        <AssetRequestStatusBadge status={r.status} />
                        {r.review_notes && <div className="mt-1 max-w-xs text-xs text-muted-foreground">“{r.review_notes}”</div>}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {r.reviewer?.full_name ?? "—"}
                        {r.reviewed_at && <div className="text-xs text-muted-foreground">{formatDate(r.reviewed_at)}</div>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
