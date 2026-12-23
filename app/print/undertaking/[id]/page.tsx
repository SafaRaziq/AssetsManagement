import { notFound } from "next/navigation";
import {
  Acknowledgement, Block, cell, FormHeader, PairRow, PrintedFooter, PrintPage, SectionBar, TickGrid,
} from "@/components/print/paper-form";
import { ASSET_REQUEST_STATUS_LABELS, SPEC_KEYS } from "@/lib/asset-requests";
import { brandStyle } from "@/lib/brand-color";
import { formatDate } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { ASSET_REQUEST_FORM } from "@/lib/item-requests";
import { requireOrg } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";
import { cn, isUuid } from "@/lib/utils";

export const metadata = { title: "Asset request form" };

/** Section C of the paper form. A request in the system is always "New or Additional Asset". */
const REQUEST_TYPES = [
  { value: "new", label: "New or Additional Asset" },
  { value: "return", label: "Return Asset (Asset no longer required)" },
  { value: "change", label: "Change Existing Asset" },
  { value: "other", label: "Other (please specify below)" },
];

/**
 * The Asset Request Form (ARF/001) for one asset request, ready to print on A4:
 * /print/undertaking/<request id> (the old address is kept so existing links work).
 *
 * After asking for an asset, the employee prints this form, signs it, and the
 * ICT Officer / Administrator and the Head of Department sign it too. Same
 * layout as the company's Word form, without the logo; the form is in English
 * like the paper original. Lives outside the (app) folder: no sidebar.
 *
 * Who may open it: the person who made the request, and Administrators / ICT
 * Officers. The database function asset_request_form() checks this and returns
 * no row for anyone else (then: 404).
 */
export default async function AssetRequestFormPage({ params }: PageProps<"/print/undertaking/[id]">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { organization } = await requireOrg();
  const t = await getT();
  const supabase = await createClient();
  const { data } = await supabase.rpc("asset_request_form", { p_request_id: id });
  const form = data?.[0];
  if (!form) notFound();

  // Short reference number to write on files and folders, e.g. "AR-1A2B3C4D".
  const reference = `AR-${form.request_id.slice(0, 8).toUpperCase()}`;
  const custom = (form.custom_fields ?? {}) as Record<string, unknown>;
  const specs = SPEC_KEYS.filter((s) => custom[s.key] !== undefined && custom[s.key] !== null && custom[s.key] !== "")
    .map((s) => s.label(custom[s.key])).join(" · ");
  const assetLine = [
    form.asset_tag + (form.old_tag ? ` (${form.old_tag})` : ""),
    form.asset_name,
    [form.brand, form.model].filter(Boolean).join(" "),
    form.serial_number && `S/N ${form.serial_number}`,
  ].filter(Boolean).join(" · ");

  return (
    <PrintPage backHref="/asset-requests" backLabel={t("Asset requests")} style={brandStyle(organization.brand_color)}
      hint={t("Print this form, sign it and hand it to the ICT Officer or an Administrator.")}>
      <FormHeader code={ASSET_REQUEST_FORM.code} effective={formatDate(ASSET_REQUEST_FORM.effective)}
        company={form.company_name} title={ASSET_REQUEST_FORM.title} no={reference} date={formatDate(form.created_at)} />

      <SectionBar letter="A" title="General information" note="to be completed by applicant" />
      <Block>
        <PairRow pairs={[["Company name", form.company_name]]} />
        <PairRow pairs={[["Department / Unit", form.department]]} />
      </Block>

      <SectionBar letter="B" title="Applicant" note="To be filled in by the applicant" />
      <Block>
        <PairRow pairs={[["Name", form.employee_name], ["Position", form.job_title]]} />
        <PairRow pairs={[["Staff Id", form.staff_no], ["Email", form.email]]} />
      </Block>

      <SectionBar letter="C" title="Asset request" note="To be filled in by the applicant" />
      <TickGrid options={REQUEST_TYPES} ticked={["new"]} />
      <Block><tr><td className={cell}>Other :</td></tr></Block>

      <SectionBar letter="D" title="Asset required" note="To be filled in by the applicant" />
      <Block>
        {/* Four lines like the paper form: the asset, its specification, the reason, one free line. */}
        <tr className="h-[11mm]"><td className={cell}>{assetLine}</td><td className={cn(cell, "w-[50mm]")}>{form.category} · Qty 1</td></tr>
        <tr className="h-[11mm]"><td className={cell}>{specs}</td><td className={cell} /></tr>
        <tr className="h-[11mm]"><td className={cell}>Reason : <span className="whitespace-pre-line">{form.reason}</span></td><td className={cell} /></tr>
        <tr className="h-[11mm]"><td className={cell} /><td className={cell} /></tr>
      </Block>

      <Acknowledgement letter="E" applicant={form.employee_name} it={form.reviewer_name ?? ""} />

      <PrintedFooter text={`${reference} · ${ASSET_REQUEST_STATUS_LABELS[form.status]} · printed ${formatDate(new Date().toISOString())}`} />
    </PrintPage>
  );
}
