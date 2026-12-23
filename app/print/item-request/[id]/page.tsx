import { notFound } from "next/navigation";
import {
  Acknowledgement, Block, cell, FormHeader, InlineTicks, PairRow, PrintedFooter, PrintPage, SectionBar, TickGrid,
} from "@/components/print/paper-form";
import { brandStyle } from "@/lib/brand-color";
import { formatDate } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import {
  FULFIL_METHODS, ITEM_REQUEST_FORMS, ITEM_REQUEST_REASONS, ITEM_REQUEST_STATUS_LABELS, ITEM_ROWS, itemRequestCode, OLD_ITEM_ACTIONS,
  type ReplacementItem, type UpgradeItem,
} from "@/lib/item-requests";
import { requireOrg } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";
import { cn, isUuid } from "@/lib/utils";

export const metadata = { title: "Replacement / upgrade form" };

/**
 * The printable A4 form of one replacement item / upgrade request:
 * /print/item-request/<id>. Same layout as the IT department's Word forms
 * (ARIF/002 and AURF/003), without the logo. The form itself is in English,
 * like the paper original. Data from item_request_list() (only for people who
 * may see the request, else 404). Section F is filled once the work is done;
 * the signatures are done on paper.
 */
export default async function ItemRequestPrintPage({ params }: PageProps<"/print/item-request/[id]">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { organization } = await requireOrg();
  const t = await getT();
  const supabase = await createClient();
  const { data } = await supabase.rpc("item_request_list", { p_request_id: id });
  const r = data?.[0];
  if (!r) notFound();

  const form = ITEM_REQUEST_FORMS[r.kind];
  const replacement = r.kind === "replacement";
  const code = itemRequestCode(r.kind, r.request_no);
  const done = r.status === "completed";
  // Always at least 4 rows in section E, like the paper form.
  const items = r.items as unknown[];
  const rowCount = Math.max(ITEM_ROWS, items.length);

  return (
    <PrintPage backHref={`/item-requests/${r.id}`} backLabel={t("Back to the request")} style={brandStyle(organization.brand_color)}
      hint={t("Print the form, sign it and get it signed by IT and your Head of Department.")}>
      <FormHeader code={form.code} effective={formatDate(form.effective)} company={r.company_name}
        title={form.title} no={code} date={formatDate(r.created_at)} />

      <SectionBar letter="A" title="General information" note="to be completed by applicant" />
      <Block>
        <PairRow pairs={[["Company name", r.company_name]]} />
        <PairRow pairs={[["Department / Unit", r.department]]} />
      </Block>

      <SectionBar letter="B" title="Applicant" note="To be filled in by the applicant" />
      <Block>
        <PairRow pairs={[["Name", r.employee_name], ["Position", r.job_title]]} />
        <PairRow pairs={[["Staff Id", r.staff_no], ["Email", r.email]]} />
      </Block>

      <SectionBar letter="C" title="Asset details" note="To be filled in by the applicant" />
      <Block>
        <PairRow pairs={[["Asset Tag No.", r.asset_tag], ["Asset Type", r.category]]} />
        <PairRow pairs={[["Brand / Model", [r.brand, r.model].filter(Boolean).join(" ") || r.asset_name], ["Serial No.", r.serial_number]]} />
      </Block>

      <SectionBar letter="D" title={replacement ? "Reason for replacement" : "Type of upgrade"} note="To be filled in by the applicant" />
      <TickGrid ticked={r.reasons}
        options={ITEM_REQUEST_REASONS[r.kind].map((o) => (o.value === "other" ? { ...o, label: "Other (please specify below)" } : o))} />
      <Block><tr><td className={cell}>Other : {r.reason_other}</td></tr></Block>

      <SectionBar letter="E" title={replacement ? "Item to be replaced" : "Upgrade details"} note="To be filled in by the applicant" />
      <Block>
        <tr className="font-bold">
          <th className={cn(cell, "w-[14mm]")}>No.</th>
          {replacement ? (
            <>
              <th className={cell}>Item Description (e.g. laptop charger, battery, mouse)</th>
              <th className={cn(cell, "w-[18mm]")}>Qty</th>
              <th className={cn(cell, "w-[50mm]")}>Old Item Returned (Yes / No)</th>
            </>
          ) : (
            <>
              <th className={cell}>Component (e.g. RAM, SSD)</th>
              <th className={cell}>Current Specification</th>
              <th className={cell}>Requested Specification</th>
              <th className={cn(cell, "w-[18mm]")}>Qty</th>
            </>
          )}
        </tr>
        {Array.from({ length: rowCount }, (_, i) => {
          const item = items[i];
          return (
            <tr key={i} className="h-[6.5mm]">
              <td className={cn(cell, "text-center")}>{i + 1}</td>
              {replacement ? (() => {
                const it = item as ReplacementItem | undefined;
                return <><td className={cell}>{it?.description}</td><td className={cn(cell, "text-center")}>{it?.qty}</td>
                  <td className={cn(cell, "text-center")}>{it ? (it.old_returned ? "Yes" : "No") : ""}</td></>;
              })() : (() => {
                const it = item as UpgradeItem | undefined;
                return <><td className={cell}>{it?.component}</td><td className={cell}>{it?.current}</td>
                  <td className={cell}>{it?.requested}</td><td className={cn(cell, "text-center")}>{it?.qty}</td></>;
              })()}
            </tr>
          );
        })}
      </Block>
      <Block>
        <tr className="h-[14mm]">
          <td className={cell}>
            {replacement ? "Description of problem" : "Reason for upgrade"} :{" "}
            <span className="whitespace-pre-line">{r.problem}</span>
          </td>
        </tr>
      </Block>

      <SectionBar letter="F" title="For IT use only" note="To be filled in by IT" />
      <Block>
        {/* Upgrade: "Compatibility checked" shares the line with "Part source" (keeps the form on one page). */}
        <tr><td className={cell} colSpan={4}>
          {!replacement && (
            <span className="mr-8">
              <InlineTicks label="Compatibility checked" value={done ? (r.compatibility_checked ? "yes" : "no") : null}
                options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} />
            </span>
          )}
          <InlineTicks label={replacement ? "Replacement method" : "Part source"} options={FULFIL_METHODS[r.kind]}
            value={done ? r.fulfil_method : null} />
        </td></tr>
        <PairRow pairs={[
          [replacement ? "New Item Serial No." : "New Part Serial No.", done ? r.new_serial : ""],
          [replacement ? "Date Issued" : "Date Completed", done && r.completed_on ? formatDate(r.completed_on) : ""],
        ]} />
        <tr><td className={cell} colSpan={4}>
          <InlineTicks label={replacement ? "Old item" : "Old part"} options={OLD_ITEM_ACTIONS[r.kind]}
            value={done ? r.old_item_action : null} />
        </td></tr>
      </Block>

      <Acknowledgement letter="G" applicant={r.employee_name}
        it={r.completer_name ?? r.reviewer_name ?? ""} itRemarks={r.remarks} />

      <PrintedFooter text={`${code} · ${ITEM_REQUEST_STATUS_LABELS[r.status]} · printed ${formatDate(new Date().toISOString())}`} />
    </PrintPage>
  );
}
