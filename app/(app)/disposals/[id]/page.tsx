import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleCheck, Clock } from "lucide-react";
import { BackLink } from "@/components/app/back-link";
import { CancelForm, CompleteForm, ReviewForm } from "@/components/disposals/disposal-actions";
import { DisposalStatusBadge } from "@/components/disposals/status-badge";
import { StatusBadge } from "@/components/assets/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { holderLabel } from "@/lib/assets";
import { DISPOSAL_METHOD_LABELS } from "@/lib/disposal";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Disposal request" };

/** The message shown after an action (?notice=…). */
const NOTICES: Record<string, string> = {
  requested: "Request sent. An Administrator will approve or reject it.",
  approved: "Approved. When the asset has really gone, mark it as disposed.",
  rejected: "Rejected. The asset stays in the register.",
  completed: "Done: the asset is now Disposed.",
  cancelled: "The request was cancelled.",
};

/**
 * One disposal request. URL: /disposals/<id>
 * Left: what happened so far (requested → reviewed → disposed).
 * Right: the next step, only for the people who may do it.
 */
export default async function DisposalPage({ params, searchParams }: PageProps<"/disposals/[id]">) {
  const t = await getT(); // English / Malay (lib/i18n)
  const { id } = await params;
  const { notice } = await searchParams;
  const { organization, role } = await requireOrg();
  if (!can(role, "viewAllAssets") || !isUuid(id)) notFound();
  const user = await requireUser();

  const supabase = await createClient();
  const { data: r } = await supabase
    .from("disposal_requests")
    .select("*, asset:assets(id, asset_tag, old_tag, name, status, purchase_cost, purchase_date, holder:employees(full_name), held_department:departments!assets_assigned_department_fk(name)), requester:profiles!disposal_requests_requested_by_fkey(full_name), reviewer:profiles!disposal_requests_reviewed_by_fkey(full_name), completer:profiles!disposal_requests_completed_by_fkey(full_name), canceller:profiles!disposal_requests_cancelled_by_fkey(full_name)")
    .eq("organization_id", organization.id)
    .eq("id", id)
    .maybeSingle();
  if (!r || !r.asset) notFound();

  const money = (n: number | null) => formatMoney(n, organization.currency);
  const isAdmin = can(role, "approveDisposals");
  const isRequester = r.requested_by === user.id;
  const open = r.status === "pending" || r.status === "approved";

  // What the current user can do next (the database checks again).
  const canReview = r.status === "pending" && isAdmin && !isRequester;
  const canComplete = r.status === "approved" && can(role, "manageAssets");
  const canCancel = open && ((isRequester && can(role, "manageAssets")) || isAdmin);

  return (
    <div className="grid max-w-5xl gap-6">
      <BackLink href="/disposals">Disposals</BackLink>

      {typeof notice === "string" && NOTICES[notice] && (
        <Alert><CircleCheck /><AlertDescription>{t(NOTICES[notice])}</AlertDescription></Alert>
      )}

      <div>
        <p className="text-sm text-muted-foreground">{t("Disposal request")} · {t(DISPOSAL_METHOD_LABELS[r.method])}</p>
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold">
          <Link href={`/assets/${r.asset.id}`} className="hover:underline">
            <span className="font-mono text-lg text-muted-foreground">{r.asset.asset_tag}</span> {r.asset.name}
          </Link>
          <DisposalStatusBadge status={r.status} />
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {t("Asset now:")} <StatusBadge status={r.asset.status} />
          {holderLabel(r.asset.holder, r.asset.held_department, t) && <span>{t("held by {name}", { name: holderLabel(r.asset.holder, r.asset.held_department, t) ?? "" })}</span>}
          {r.asset.purchase_cost !== null && (
            <span>· {t("bought for {amount} on {date}", { amount: money(r.asset.purchase_cost), date: formatDate(r.asset.purchase_date) })}</span>
          )}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* What happened so far, as a simple timeline. */}
        <Card>
          <CardHeader><CardTitle>{t("History of this request")}</CardTitle></CardHeader>
          <CardContent>
            <ol className="grid gap-5 border-l pl-5">
              <Step title={t("Requested by {name}", { name: r.requester?.full_name ?? "—" })} when={formatDateTime(r.created_at)} done>
                <p>{r.reason}</p>
                <p className="text-muted-foreground">
                  {t("Method")}: {t(DISPOSAL_METHOD_LABELS[r.method])}
                  {r.estimated_value !== null && <> · {t("estimated value {amount}", { amount: money(r.estimated_value) })}</>}
                </p>
              </Step>

              {r.reviewed_at ? (
                <Step title={t(r.status === "rejected" ? "Rejected by {name}" : "Approved by {name}", { name: r.reviewer?.full_name ?? "—" })}
                  when={formatDateTime(r.reviewed_at)} done>
                  {r.review_notes && <p>{r.review_notes}</p>}
                </Step>
              ) : r.status === "pending" && (
                <Step title={t("Waiting for an Administrator to approve or reject")} />
              )}

              {r.status === "completed" ? (
                <Step title={t("Disposed on {date}", { date: formatDate(r.disposed_on) })}
                  when={r.completer?.full_name ? t("Recorded by {name}", { name: r.completer.full_name }) : undefined} done>
                  <p>{t("Amount received: {amount}", { amount: money(r.disposal_value) })}</p>
                  {r.disposal_notes && <p>{r.disposal_notes}</p>}
                </Step>
              ) : r.status === "approved" && (
                <Step title={t("Waiting for the asset to be disposed of")} />
              )}

              {r.status === "cancelled" && (
                <Step title={r.canceller?.full_name ? t("Cancelled by {name}", { name: r.canceller.full_name }) : t("Cancelled")}
                  when={formatDateTime(r.updated_at)} done />
              )}
            </ol>
          </CardContent>
        </Card>

        {/* The next step, only for the people who may do it. */}
        <div className="grid h-fit gap-6">
          {canReview && (
            <Card>
              <CardHeader>
                <CardTitle>{t("Approve or reject")}</CardTitle>
                <CardDescription>{t("Nothing changes on the asset yet when you approve.")}</CardDescription>
              </CardHeader>
              <CardContent><ReviewForm requestId={r.id} /></CardContent>
            </Card>
          )}
          {r.status === "pending" && !canReview && (
            <Card>
              <CardHeader>
                <CardTitle>{t("Next step")}</CardTitle>
                <CardDescription>
                  {t(isAdmin && isRequester
                    ? "This is your own request: another Administrator must approve or reject it."
                    : "An Administrator must approve or reject this request.")}
                </CardDescription>
              </CardHeader>
            </Card>
          )}
          {canComplete && (
            <Card>
              <CardHeader>
                <CardTitle>{t("Mark as disposed")}</CardTitle>
                <CardDescription>{t("Do this when the asset has really left the company.")}</CardDescription>
              </CardHeader>
              <CardContent>
                <CompleteForm requestId={r.id} currency={organization.currency} sold={r.method === "sold"} />
              </CardContent>
            </Card>
          )}
          {canCancel && (
            <Card>
              <CardHeader>
                <CardTitle>{t("Changed your mind?")}</CardTitle>
                <CardDescription>{t("The asset stays in the register as it is.")}</CardDescription>
              </CardHeader>
              <CardContent><CancelForm requestId={r.id} /></CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

/** One point of the timeline: a dot (filled when done), a title, a time and details. */
function Step({ title, when, done = false, children }: {
  title: string; when?: string; done?: boolean; children?: React.ReactNode;
}) {
  return (
    <li className="relative grid gap-1 text-sm">
      <span className={`absolute top-0.5 -left-[27px] flex size-3.5 items-center justify-center rounded-full border-2 bg-background ${done ? "border-primary bg-primary" : "border-muted-foreground"}`} aria-hidden />
      <p className="flex flex-wrap items-center gap-2 font-medium">
        {!done && <Clock className="size-4 text-muted-foreground" />}{title}
      </p>
      {when && <p className="text-xs text-muted-foreground">{when}</p>}
      {children}
    </li>
  );
}
