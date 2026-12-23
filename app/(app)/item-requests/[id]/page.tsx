import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleCheck, Printer } from "lucide-react";
import { BackLink } from "@/components/app/back-link";
import { CancelItemButton, CompleteItemForm, ReviewItemButtons } from "@/components/item-requests/item-request-actions";
import { ItemRequestStatusBadge } from "@/components/item-requests/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { TIME_ZONE } from "@/lib/config";
import { formatDate } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import {
  FULFIL_METHODS, ITEM_REQUEST_FORMS, ITEM_REQUEST_REASONS, itemRequestCode, labelOf, OLD_ITEM_ACTIONS,
  type ReplacementItem, type UpgradeItem,
} from "@/lib/item-requests";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";

export const metadata = { title: "Replacement / upgrade request" };

/**
 * One replacement / upgrade request: sections A-F as on the paper form, and the
 * next step for whoever may take it (approve / reject, complete, cancel, print).
 */
export default async function ItemRequestPage({ params, searchParams }: PageProps<"/item-requests/[id]">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const sent = (await searchParams).sent === "1";
  const t = await getT();
  const user = await requireUser();
  const { role } = await requireOrg();
  const canReview = can(role, "reviewAssetRequests");

  const supabase = await createClient();
  const { data } = await supabase.rpc("item_request_list", { p_request_id: id });
  const r = data?.[0];
  if (!r) notFound(); // not there, or not allowed to see it

  const form = ITEM_REQUEST_FORMS[r.kind];
  const replacement = r.kind === "replacement";
  const mine = r.requested_by === user.id || r.applicant_user === user.id;
  const canCancel = (r.status === "pending" && (mine || canReview)) || (r.status === "approved" && canReview);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
  const reasons = r.reasons.map((v) => t(labelOf(ITEM_REQUEST_REASONS[r.kind], v))).join(", ")
    + (r.reason_other ? `: ${r.reason_other}` : "");

  return (
    <div className="grid max-w-4xl gap-6">
      <BackLink href="/item-requests">{t("Replacement & upgrade requests")}</BackLink>
      {sent && (
        <Alert><CircleCheck /><AlertDescription>{t("Request sent. The ICT team has been told.")}</AlertDescription></Alert>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-sm text-muted-foreground">{itemRequestCode(r.kind, r.request_no)} · {form.code}</p>
          <h1 className="text-2xl font-semibold">{t(form.title)}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <ItemRequestStatusBadge status={r.status} />
            {t("Sent {date} by {name}", { date: formatDate(r.created_at), name: r.requester_name ?? "—" })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={`/print/item-request/${r.id}`}><Printer /> {t("Print form")}</Link>
          </Button>
          {canCancel && <CancelItemButton requestId={r.id} />}
        </div>
      </div>

      {canReview && r.status === "pending" && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>{t("Your decision")}</CardTitle>
            <CardDescription>{t("Approve the request, or reject it with a reason.")}</CardDescription>
          </CardHeader>
          <CardContent><ReviewItemButtons requestId={r.id} /></CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="grid gap-5 text-sm">
          <Block title={t("A. Company & department")}>
            <Pairs rows={[[t("Company name"), r.company_name], [t("Department / Unit"), r.department]]} />
          </Block>
          <Block title={t("B. Applicant")}>
            <Pairs rows={[[t("Name"), r.employee_name], [t("Position"), r.job_title], [t("Staff ID"), r.staff_no], [t("E-mail"), r.email]]} />
          </Block>
          <Block title={t("C. Asset details")}>
            <Pairs rows={[
              [t("Asset tag no."), <Link key="a" href={`/assets/${r.asset_id}`} className="font-mono text-primary hover:underline">{r.asset_tag}</Link>],
              [t("Asset type"), r.category], [t("Brand / model"), [r.brand, r.model].filter(Boolean).join(" ") || r.asset_name],
              [t("Serial no."), r.serial_number],
            ]} />
          </Block>
          <Block title={t(replacement ? "D. Reason for replacement" : "D. Type of upgrade")}><p>{reasons}</p></Block>
          <Block title={t(replacement ? "E. Replacement item details" : "E. Upgrade details")}>
            <table className="w-full text-left">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="w-10 py-1 font-medium">{t("No.")}</th>
                  {replacement ? (
                    <><th className="py-1 font-medium">{t("Item description")}</th><th className="py-1 font-medium">{t("Qty")}</th><th className="py-1 font-medium">{t("Old item returned")}</th></>
                  ) : (
                    <><th className="py-1 font-medium">{t("Component")}</th><th className="py-1 font-medium">{t("Current specification")}</th><th className="py-1 font-medium">{t("Requested specification")}</th><th className="py-1 font-medium">{t("Qty")}</th></>
                  )}
                </tr>
              </thead>
              <tbody>
                {(r.items as unknown[]).map((item, i) => (
                  <tr key={i} className="border-t">
                    <td className="py-1">{i + 1}</td>
                    {replacement ? (() => {
                      const it = item as ReplacementItem;
                      return <><td className="py-1">{it.description}</td><td className="py-1">{it.qty}</td><td className="py-1">{t(it.old_returned ? "Yes" : "No")}</td></>;
                    })() : (() => {
                      const it = item as UpgradeItem;
                      return <><td className="py-1">{it.component}</td><td className="py-1">{it.current || "—"}</td><td className="py-1">{it.requested}</td><td className="py-1">{it.qty}</td></>;
                    })()}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-muted-foreground">{t(replacement ? "Description of problem" : "Reason for upgrade")}</p>
            <p className="whitespace-pre-line">{r.problem}</p>
          </Block>
          {(r.status === "rejected" || r.review_notes) && (
            <Block title={t("Decision")}>
              <p>{t(r.status === "rejected" ? "Rejected by {name}" : "Approved by {name}", { name: r.reviewer_name ?? "—" })}
                {r.reviewed_at && ` · ${formatDate(r.reviewed_at)}`}{r.review_notes && `: ${r.review_notes}`}</p>
            </Block>
          )}
          {r.status === "completed" && (
            <Block title={t("F. For IT use")}>
              <Pairs rows={[
                ...(!replacement ? [[t("Compatibility checked"), t(r.compatibility_checked ? "Yes" : "No")] as [string, string]] : []),
                [t(replacement ? "Replacement method" : "Part source"), t(labelOf(FULFIL_METHODS[r.kind], r.fulfil_method))],
                [t(replacement ? "New item serial no." : "New part serial no."), r.new_serial],
                [t(replacement ? "Date issued" : "Date completed"), r.completed_on && formatDate(r.completed_on)],
                [t(replacement ? "Old item" : "Old part"), t(labelOf(OLD_ITEM_ACTIONS[r.kind], r.old_item_action))],
                [t("Remarks"), r.remarks],
                [t("Done by"), r.completer_name],
              ]} />
            </Block>
          )}
        </CardContent>
      </Card>

      {canReview && r.status === "approved" && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>{t("F. For IT use")}</CardTitle>
            <CardDescription>{t("Fill this in when the replacement / upgrade is done. Then print the form for the signatures.")}</CardDescription>
          </CardHeader>
          <CardContent><CompleteItemForm requestId={r.id} kind={r.kind} today={today} /></CardContent>
        </Card>
      )}
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Label: value pairs in two columns. */
function Pairs({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-2">
          <dt className="w-36 shrink-0 text-muted-foreground">{label}</dt>
          <dd>{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
