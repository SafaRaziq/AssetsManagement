import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/reports/print-button";
import { Button } from "@/components/ui/button";
import { ASSET_REQUEST_STATUS_LABELS, SPEC_KEYS } from "@/lib/asset-requests";
import { brandStyle } from "@/lib/brand-color";
import { formatDate } from "@/lib/format";
import type { TFunction } from "@/lib/i18n";
import { getLang, getT } from "@/lib/i18n/server";
import { requireOrg } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";

export const metadata = { title: "Asset undertaking form" };

/**
 * The asset undertaking form for one asset request, ready to print on A4:
 * /print/undertaking/<request id>
 *
 * After asking for an asset, the employee prints this form, signs it and hands
 * it to the ICT Officer or an Administrator, who signs it too when they hand
 * the asset over. Like the label page it lives outside the (app) folder, so
 * there is no sidebar around it.
 *
 * Who may open it: the person who made the request, and Administrators / ICT
 * Officers. The database function asset_request_form() checks this and returns
 * no row for anyone else (then: 404).
 */
export default async function UndertakingFormPage({ params }: PageProps<"/print/undertaking/[id]">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { organization } = await requireOrg();
  // The form prints in the language chosen with the BM / EN button.
  const [t, lang] = await Promise.all([getT(), getLang()]);
  const supabase = await createClient();
  const { data } = await supabase.rpc("asset_request_form", { p_request_id: id });
  const form = data?.[0];
  if (!form) notFound();

  // Short reference number to write on files and folders, e.g. "AR-1A2B3C4D".
  const reference = `AR-${form.request_id.slice(0, 8).toUpperCase()}`;
  const custom = (form.custom_fields ?? {}) as Record<string, unknown>;
  const specs = SPEC_KEYS.filter((s) => custom[s.key] !== undefined && custom[s.key] !== null && custom[s.key] !== "")
    .map((s) => s.label(custom[s.key])).join(" · ");

  const employeeRows: [string, string][] = [
    [t("Name"), form.employee_name],
    [t("Staff no."), form.staff_no ?? ""],
    [t("Job title"), form.job_title ?? ""],
    [t("Department"), form.department ?? ""],
    [t("E-mail"), form.email ?? ""],
  ];
  const assetRows: [string, string][] = [
    [t("Asset tag"), [form.asset_tag, form.old_tag].filter(Boolean).join("  /  ")],
    [t("Item"), form.asset_name],
    [t("Category"), form.category ?? ""],
    [t("Brand / model"), [form.brand, form.model].filter(Boolean).join(" ")],
    [t("Serial no."), form.serial_number ?? ""],
    ...(specs ? [[t("Specification"), specs] as [string, string]] : []),
  ];

  return (
    <div style={brandStyle(organization.brand_color)} className="brand-scope min-h-screen bg-muted/40 print:min-h-0 print:bg-white">
      {/* A4 portrait with 12 mm margins: the whole form fits on ONE sheet. */}
      <style>{"@page { size: A4; margin: 12mm; }"}</style>

      {/* Toolbar: only on screen. */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b bg-background/90 px-4 py-3 backdrop-blur print:hidden">
        <Button variant="ghost" asChild><Link href="/asset-requests"><ArrowLeft /> {t("Asset requests")}</Link></Button>
        <p className="text-sm text-muted-foreground">
          {t("Print this form, sign it and hand it to the ICT Officer or an Administrator.")}
        </p>
        <div className="ml-auto"><PrintButton /></div>
      </div>

      {/* The sheet: looks like paper on screen, plain on the printout. */}
      <article className="mx-auto my-6 w-full max-w-[210mm] bg-white p-[12mm] text-[10pt] leading-snug text-black shadow-md print:my-0 print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b-2 border-black pb-2">
          <div>
            <p className="text-[9pt] uppercase tracking-wider">{form.company_name}</p>
            {/* The title in the chosen language, with the other language under it. */}
            <h1 className="text-[16pt] font-bold">{t("Asset Undertaking Form")}</h1>
            <p className="text-[9pt]">{lang === "ms" ? "Asset Undertaking Form" : "Borang Akuan Penerimaan Aset"}</p>
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-3 text-[9pt]">
            <dt>{t("Reference")}</dt><dd className="font-mono font-semibold">{reference}</dd>
            <dt>{t("Date requested")}</dt><dd>{formatDate(form.created_at)}</dd>
            <dt>{t("Status")}</dt><dd>{t(ASSET_REQUEST_STATUS_LABELS[form.status])}</dd>
          </dl>
        </header>

        <Section title={t("A. Employee details")}>
          <DetailTable rows={employeeRows} />
        </Section>

        <Section title={t("B. Asset details")}>
          <DetailTable rows={assetRows} />
        </Section>

        <Section title={t("C. Reason for the request")}>
          <p className="min-h-[10mm] border border-black p-2 whitespace-pre-line">{form.reason}</p>
        </Section>

        <Section title={t("D. Undertaking")}>
          <p>
            {t("I,")} <b>{form.employee_name}</b>{form.staff_no ? ` (${form.staff_no})` : ""},{" "}
            {t("acknowledge that I have received the asset described above, which remains the property of {company}, and I undertake to:", { company: form.company_name })}
          </p>
          <ol className="mt-1.5 grid list-decimal gap-0.5 pl-6">
            <li>{t("use the asset for official company work only;")}</li>
            <li>{t("take good care of it and keep it safe from loss, theft and damage;")}</li>
            <li>{t("not lend, sell or give it to anyone else, and not change its hardware or software without approval from the ICT Officer;")}</li>
            <li>{t("report any fault, damage, loss or theft to the ICT Officer immediately (for theft, also make a police report);")}</li>
            <li>{t("return the asset with all its accessories, in good condition, when asked to, when I change position, or when I leave the company;")}</li>
            <li>{t("accept that the company may ask me to pay for the repair or replacement if the asset is lost or damaged through my negligence.")}</li>
          </ol>
        </Section>

        {/* Signatures: employee on the left, ICT Officer / Administrator on the right. */}
        <section className="mt-4 grid grid-cols-2 gap-10 break-inside-avoid">
          <SignatureBox t={t} title={t("Received by (employee)")} name={form.employee_name} />
          <SignatureBox t={t} title={t("Issued by (ICT Officer / Administrator)")} name={form.reviewer_name ?? ""} stamp />
        </section>

        <Section title={t("E. For ICT use only")}>
          <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-[9.5pt]">
            <Line label={t("Handed over on")} />
            <Line label={t("Signed form received on")} />
            <p className="col-span-2">
              {t("Condition:")} <Box /> {t("New")} <Box /> {t("Good")} <Box /> {t("Fair")}
              <span className="ml-6">{t("Accessories:")}</span> <Box /> {t("Charger")} <Box /> {t("Bag")} <Box /> {t("Mouse")} <Box /> {t("Other:")} ____________
            </p>
          </div>
        </Section>

        <footer className="mt-3 border-t border-black pt-2 text-[8.5pt]">
          {t("Return this signed form to the ICT Officer or an Administrator. The asset is handed over after the signed form is received. Keep a copy for yourself.")}
          {" | "}{t("Printed {date}", { date: formatDate(new Date().toISOString()) })} | {reference}
        </footer>
      </article>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-3 break-inside-avoid">
      <h2 className="mb-1 text-[11pt] font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** Label | value rows with thin black lines, like a paper form. */
function DetailTable({ rows }: { rows: [string, string][] }) {
  return (
    <table className="w-full border-collapse">
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label}>
            <th scope="row" className="w-[38mm] border border-black bg-neutral-100 px-2 py-0.5 text-left font-medium">{label}</th>
            <td className="border border-black px-2 py-0.5">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A space to sign, with name and date lines below. */
function SignatureBox({ t, title, name, stamp = false }: { t: TFunction; title: string; name: string; stamp?: boolean }) {
  return (
    <div className="grid gap-1.5 text-[9.5pt]">
      <p className="font-semibold">{title}</p>
      <div className="h-[14mm] border-b border-black" aria-label={t("Signature")} />
      <p>{t(stamp ? "Signature & stamp" : "Signature")}</p>
      <p>{t("Name")}: <span className="inline-block min-w-[55mm] border-b border-black">{name}</span></p>
      <p>{t("Date")}: <span className="inline-block min-w-[35mm] border-b border-black">&nbsp;</span></p>
    </div>
  );
}

function Line({ label }: { label: string }) {
  return <p>{label}: <span className="inline-block min-w-[40mm] border-b border-black">&nbsp;</span></p>;
}

/** An empty tick box. */
function Box() {
  return <span className="mx-1 inline-block size-[3.5mm] translate-y-[0.5mm] border border-black" aria-hidden />;
}
