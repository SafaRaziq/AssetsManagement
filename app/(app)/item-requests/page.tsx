import Link from "next/link";
import { ArrowUpCircle, ChevronRight, Wrench } from "lucide-react";
import { ItemRequestStatusBadge } from "@/components/item-requests/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { ITEM_REQUEST_FORMS, itemRequestCode, type ItemRequestRow } from "@/lib/item-requests";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Replacement & upgrade requests" };

/**
 * Replacement item and upgrade requests. URL: /item-requests (everyone).
 *
 *   1. Waiting for approval / To complete (Administrator / ICT Officer)
 *   2. My requests (I am the applicant or I sent it)
 *   3. All requests (roles that see all: Admin, ICT Officer, Viewer, Auditor)
 *
 * Everything comes from ONE database function, item_request_list(), which only
 * returns what the user may see.
 */
export default async function ItemRequestsPage() {
  const user = await requireUser();
  const t = await getT();
  const { role } = await requireOrg();
  const canReview = can(role, "reviewAssetRequests");
  const seesAll = canReview || can(role, "viewAllAssets");

  const supabase = await createClient();
  const { data } = await supabase.rpc("item_request_list");
  const requests = data ?? [];
  const mine = requests.filter((r) => r.requested_by === user.id || r.applicant_user === user.id);
  const waiting = requests.filter((r) => r.status === "pending");
  const toComplete = requests.filter((r) => r.status === "approved");

  return (
    <div className="grid max-w-5xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("Replacement & upgrade requests")}</h1>
          <p className="text-muted-foreground">
            {t("Ask for a replacement part (charger, battery, mouse…) or an upgrade (RAM, storage, software) for an asset you use.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link href="/item-requests/new?kind=replacement"><Wrench /> {t("New replacement request")}</Link></Button>
          <Button asChild><Link href="/item-requests/new?kind=upgrade"><ArrowUpCircle /> {t("New upgrade request")}</Link></Button>
        </div>
      </div>

      {canReview && (waiting.length > 0 || toComplete.length > 0) && (
        <div className="grid gap-6 md:grid-cols-2">
          <RequestCard title={t("Waiting for approval")} description={t("Approve or reject")} rows={waiting} t={t} />
          <RequestCard title={t("Approved, to complete")} description={t("Do the work, then fill in section F")} rows={toComplete} t={t} />
        </div>
      )}

      <RequestCard title={t("My requests")} description={t("Requests where you are the applicant, or that you sent")}
        rows={mine} t={t} empty={t("You have not sent any request yet.")} />

      {seesAll && (
        <RequestCard title={t("All requests")} description={t("Newest first")} rows={requests} t={t}
          empty={t("No requests yet.")} />
      )}
    </div>
  );
}

function RequestCard({ title, description, rows, t, empty }: {
  title: string; description: string; rows: ItemRequestRow[]; t: Awaited<ReturnType<typeof getT>>; empty?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title} <span className="text-muted-foreground tabular-nums">({rows.length})</span></CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty ?? t("Nothing here.")}</p>
        ) : (
          <ul className="grid gap-1">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/item-requests/${r.id}`}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-2 py-2 text-sm hover:bg-accent">
                  <span className="font-mono text-xs font-semibold">{itemRequestCode(r.kind, r.request_no)}</span>
                  <span className="text-muted-foreground">{t(ITEM_REQUEST_FORMS[r.kind].short)}</span>
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-mono text-xs text-muted-foreground">{r.asset_tag}</span> {r.asset_name}
                    <span className="text-muted-foreground"> · {r.employee_name}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{formatDate(r.created_at)}</span>
                  <ItemRequestStatusBadge status={r.status} />
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
