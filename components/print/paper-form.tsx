import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/reports/print-button";
import { Button } from "@/components/ui/button";
import { CONFIDENTIALITY_TEXT } from "@/lib/item-requests";
import { cn } from "@/lib/utils";

/**
 * Building blocks for the company's paper forms (A4, black lines, grey section
 * bars), used by:
 *   /print/item-request/<id>   Asset Replacement Item Form / Asset Upgrade Request Form
 *   /print/undertaking/<id>    Asset Request Form
 *
 * Every block is a full-width bordered table; `-mt-px` makes the borders of two
 * blocks overlap, so the whole form looks like ONE grid, like the Word original.
 * There is no logo on purpose: the company NAME comes from the database.
 */

/** The page around the sheet: a toolbar on screen (back + print) and the A4 sheet. */
export function PrintPage({ backHref, backLabel, hint, style, children }: {
  backHref: string; backLabel: string; hint: string; style?: React.CSSProperties; children: React.ReactNode;
}) {
  return (
    <div style={style} className="brand-scope min-h-screen bg-muted/40 print:min-h-0 print:bg-white">
      {/* A4 portrait with 12 mm margins: the whole form fits on ONE sheet. */}
      <style>{"@page { size: A4; margin: 12mm; }"}</style>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b bg-background/90 px-4 py-3 backdrop-blur print:hidden">
        <Button variant="ghost" asChild><Link href={backHref}><ArrowLeft /> {backLabel}</Link></Button>
        <p className="text-sm text-muted-foreground">{hint}</p>
        <div className="ml-auto"><PrintButton /></div>
      </div>
      <article className="mx-auto my-6 w-full max-w-[210mm] bg-white p-[12mm] text-[9.5pt] leading-snug text-black shadow-md print:my-0 print:max-w-none print:p-0 print:shadow-none">
        {children}
      </article>
    </div>
  );
}

/** Form code + effective date (top right), then the title box with No. and Date. */
export function FormHeader({ code, effective, company, title, no, date }: {
  code: string; effective: string; company: string; title: string; no: string; date: string;
}) {
  return (
    <header className="mb-4">
      <p className="text-right text-[9pt] leading-tight">
        {code}<br /><i className="text-[7.5pt]">Effective date: {effective}</i>
      </p>
      <div className="mt-1 grid grid-cols-[1fr_auto] border border-black">
        <div className="px-4 py-2">
          <p className="text-[14pt] font-bold uppercase leading-tight">{company}</p>
          <p className="text-[14pt] font-bold uppercase leading-tight">{title}</p>
        </div>
        <table className="border-collapse self-stretch text-[9pt]">
          <tbody>
            <tr><th className="w-16 border-l border-black px-1.5 text-left align-top font-normal">No.</th>
              <td className="w-36 border-l border-black px-1.5 align-top font-mono">{no}</td></tr>
            <tr><th className="border-l border-t border-black px-1.5 text-left align-top font-normal">Date.</th>
              <td className="border-l border-t border-black px-1.5 align-top">{date}</td></tr>
          </tbody>
        </table>
      </div>
    </header>
  );
}

/** "SECTION A : GENERAL INFORMATION (to be completed by applicant)" */
export function SectionBar({ letter, title, note }: { letter: string; title: string; note?: string }) {
  return (
    <div className="-mt-px border border-black bg-neutral-300 px-1.5 py-px text-[9pt] font-bold uppercase print:bg-neutral-300">
      SECTION {letter} : {title}{note && <i className="ml-2 font-normal normal-case">({note})</i>}
    </div>
  );
}

/** A bordered table block (the cells use the `cell` class below). */
export function Block({ children, className }: { children: React.ReactNode; className?: string }) {
  return <table className={cn("-mt-px w-full table-fixed border-collapse", className)}><tbody>{children}</tbody></table>;
}

/** Class for one cell of a Block. */
export const cell = "border border-black px-1.5 py-1 align-top";

/** Label | value | label | value (e.g. Name ... Position ...). */
export function PairRow({ pairs }: { pairs: [string, React.ReactNode][] }) {
  return (
    <tr>
      {pairs.map(([label, value]) => (
        <FragmentPair key={label} label={label} value={value} wide={pairs.length === 1} />
      ))}
    </tr>
  );
}
function FragmentPair({ label, value, wide }: { label: string; value: React.ReactNode; wide: boolean }) {
  return (
    <>
      <th className={cn(cell, "w-[32mm] text-left font-normal")}>{label}</th>
      <td className={cell} colSpan={wide ? 3 : 1}>{value}</td>
    </>
  );
}

/** A tick box, ticked or empty. */
export function Tick({ checked = false, className }: { checked?: boolean; className?: string }) {
  return (
    <span aria-label={checked ? "ticked" : "not ticked"}
      className={cn("inline-grid size-[3.6mm] place-items-center border border-black text-[8pt] font-bold leading-none", className)}>
      {checked ? "✓" : ""}
    </span>
  );
}

/** Two tick choices per row, like section D: label | box | label | box. */
export function TickGrid({ options, ticked }: { options: { value: string; label: string }[]; ticked: string[] }) {
  const rows: { value: string; label: string }[][] = [];
  for (let i = 0; i < options.length; i += 2) rows.push(options.slice(i, i + 2));
  return (
    <Block>
      {rows.map((row, i) => (
        <tr key={i}>
          {row.map((o) => (
            <FragmentTick key={o.value} label={o.label} checked={ticked.includes(o.value)} />
          ))}
        </tr>
      ))}
    </Block>
  );
}
function FragmentTick({ label, checked }: { label: string; checked: boolean }) {
  return (
    <>
      <td className={cn(cell, "py-1.5")}>{label}</td>
      <td className={cn(cell, "w-[18mm] text-center")}>{checked && <span className="font-bold">✓</span>}</td>
    </>
  );
}

/** Inline choices with boxes: "Replacement method : ☐ Replace from Stock ☐ Purchase New Item". */
export function InlineTicks({ label, options, value }: {
  label: string; options: { value: string; label: string }[]; value: string | null;
}) {
  return (
    <span>
      {label} :
      {options.map((o) => (
        <span key={o.value} className="ml-3 inline-flex items-center gap-1"><Tick checked={o.value === value} /> {o.label}</span>
      ))}
    </span>
  );
}

/**
 * The last section: three columns (applicant, IT, Head of Department) with
 * Name / Signature / Date, the applicant's confidentiality box and remarks.
 * Names that the system knows are printed; signatures are done on paper.
 */
export function Acknowledgement({ letter, applicant, it, itRemarks }: {
  letter: string; applicant: string; it: string; itRemarks?: string | null;
}) {
  const col = (title: string) => <th className={cn(cell, "text-left font-bold")}>{title}</th>;
  return (
    <>
      <SectionBar letter={letter} title="Asset acknowledgement" />
      <Block>
        <tr>{col("Receive by Applicant")}{col("Review by IT")}{col("Acknowledged by HOD")}</tr>
        <tr>
          <td className={cell}>Name : {applicant}</td>
          <td className={cell}>Name : {it}</td>
          <td className={cell}>Name :</td>
        </tr>
        <tr className="h-[11mm]">
          <td className={cell}>Signature :</td><td className={cell}>Signature :</td><td className={cell}>Signature :</td>
        </tr>
        <tr className="h-[8mm]">
          <td className={cell}>Date :</td><td className={cell}>Date :</td><td className={cell}>Date :</td>
        </tr>
        <tr className="h-[24mm]">
          <td className={cell}>
            <span className="flex gap-2">
              <Tick className="mt-0.5 size-[4.5mm] shrink-0" />
              <span className="text-[8.5pt]">{CONFIDENTIALITY_TEXT}</span>
            </span>
          </td>
          <td className={cell}>Remarks : {itRemarks}</td>
          <td className={cell}>Remarks :</td>
        </tr>
      </Block>
    </>
  );
}

/** "Printed 23 Dec 2026 | RPL-0007" under the form (small). */
export function PrintedFooter({ text }: { text: string }) {
  return <p className="mt-2 text-right text-[7.5pt] text-neutral-600">{text}</p>;
}
