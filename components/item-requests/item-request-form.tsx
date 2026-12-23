"use client";

import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { submitItemRequest } from "@/app/(app)/item-requests/actions";
import { AssetPicker } from "@/components/assets/asset-picker";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { useT } from "@/components/i18n/language-provider";
import { selectClass, TextAreaField } from "@/components/master-data/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PickerAsset } from "@/lib/asset-picker";
import { ITEM_REQUEST_REASONS, ITEM_ROWS, MAX_ITEM_ROWS, type ItemRequestKind } from "@/lib/item-requests";

/** One row of the section E table while typing (all text; the server checks it). */
type Row = { desc: string; qty: string; returned: string; component: string; current: string; requested: string };
const emptyRow = (): Row => ({ desc: "", qty: "1", returned: "no", component: "", current: "", requested: "" });

/**
 * The replacement item / upgrade request form, laid out like the paper form:
 *   C. the asset (picker)  ·  D. reason tick boxes  ·  E. the table + problem
 * Sections A and B (company, department, name, staff no., e-mail) come from the
 * holder's staff record, so nobody has to type them.
 *
 * The inputs are "controlled" (kept in React state), so after an error message
 * nothing that was typed is lost.
 */
export function ItemRequestForm({ kind, assets, assetId }: {
  kind: ItemRequestKind;
  /** Assets that have a holder (staff: only their own). */
  assets: PickerAsset[];
  assetId?: string;
}) {
  const t = useT();
  const [state, formAction] = useActionState(submitItemRequest, undefined);
  const [reasons, setReasons] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: ITEM_ROWS }, emptyRow));
  const [chosen, setChosen] = useState(assetId ?? "");
  const holder = assets.find((a) => a.id === chosen)?.holder;
  const replacement = kind === "replacement";

  const setRow = (i: number, field: keyof Row, value: string) =>
    setRows((list) => list.map((r, n) => (n === i ? { ...r, [field]: value } : r)));
  const toggle = (value: string) =>
    setReasons((list) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]));

  return (
    <form action={formAction} className="grid gap-6">
      <input type="hidden" name="kind" value={kind} />

      <section className="grid gap-2">
        <h2 className="font-semibold">{t("C. Asset details")}</h2>
        <Label htmlFor="f-assetId">{t("Asset")}<span className="text-destructive" aria-hidden>*</span></Label>
        <AssetPicker assets={assets} defaultValue={assetId} onChange={setChosen} required />
        <p className="text-sm text-muted-foreground">
          {holder
            ? t("Applicant: {name}. Sections A and B (department, name, position, staff no., e-mail) are taken from this person's staff record.", { name: holder })
            : t("Only assets with a holder can be chosen: the holder is the applicant.")}
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="font-semibold">{t(replacement ? "D. Reason for replacement" : "D. Type of upgrade")}</h2>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {ITEM_REQUEST_REASONS[kind].map((r) => (
            <label key={r.value} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="reason" value={r.value} checked={reasons.includes(r.value)}
                onChange={() => toggle(r.value)} className="size-4 accent-primary" />
              {t(r.label)}
            </label>
          ))}
        </div>
        {reasons.includes("other") && (
          <Input name="reasonOther" placeholder={t("Other: say what")} maxLength={200} required
            defaultValue={state?.values?.reasonOther} aria-label={t("Other reason")} />
        )}
      </section>

      <section className="grid gap-2">
        <h2 className="font-semibold">{t(replacement ? "E. Replacement item details" : "E. Upgrade details")}</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="w-10 py-1 font-medium">{t("No.")}</th>
                {replacement ? (
                  <>
                    <th className="py-1 font-medium">{t("Item description")}</th>
                    <th className="w-20 py-1 font-medium">{t("Qty")}</th>
                    <th className="w-36 py-1 font-medium">{t("Old item returned")}</th>
                  </>
                ) : (
                  <>
                    <th className="py-1 font-medium">{t("Component")}</th>
                    <th className="py-1 font-medium">{t("Current specification")}</th>
                    <th className="py-1 font-medium">{t("Requested specification")}</th>
                    <th className="w-20 py-1 font-medium">{t("Qty")}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  <td className="py-1 tabular-nums">{i + 1}</td>
                  {replacement ? (
                    <>
                      <td className="py-1 pr-2">
                        <Input name={`desc-${i}`} value={row.desc} onChange={(e) => setRow(i, "desc", e.target.value)}
                          maxLength={200} placeholder={i === 0 ? t("e.g. Laptop charger") : ""} aria-label={t("Item description {n}", { n: i + 1 })} />
                      </td>
                      <td className="py-1 pr-2">
                        <Input name={`qty-${i}`} type="number" min={1} max={99} value={row.qty}
                          onChange={(e) => setRow(i, "qty", e.target.value)} aria-label={t("Qty")} />
                      </td>
                      <td className="py-1">
                        <select name={`returned-${i}`} value={row.returned} onChange={(e) => setRow(i, "returned", e.target.value)}
                          className={selectClass} aria-label={t("Old item returned")}>
                          <option value="yes">{t("Yes")}</option>
                          <option value="no">{t("No")}</option>
                        </select>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="py-1 pr-2">
                        <Input name={`component-${i}`} value={row.component} onChange={(e) => setRow(i, "component", e.target.value)}
                          maxLength={100} placeholder={i === 0 ? t("e.g. RAM") : i === 1 ? t("e.g. SSD") : ""} aria-label={t("Component {n}", { n: i + 1 })} />
                      </td>
                      <td className="py-1 pr-2">
                        <Input name={`current-${i}`} value={row.current} onChange={(e) => setRow(i, "current", e.target.value)}
                          maxLength={200} placeholder={i === 0 ? "8 GB" : ""} aria-label={t("Current specification")} />
                      </td>
                      <td className="py-1 pr-2">
                        <Input name={`requested-${i}`} value={row.requested} onChange={(e) => setRow(i, "requested", e.target.value)}
                          maxLength={200} placeholder={i === 0 ? "16 GB" : ""} aria-label={t("Requested specification")} />
                      </td>
                      <td className="py-1">
                        <Input name={`qty-${i}`} type="number" min={1} max={99} value={row.qty}
                          onChange={(e) => setRow(i, "qty", e.target.value)} aria-label={t("Qty")} />
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length < MAX_ITEM_ROWS && (
          <Button type="button" variant="ghost" size="sm" className="justify-self-start"
            onClick={() => setRows((list) => [...list, emptyRow()])}>
            <Plus /> {t("Add row")}
          </Button>
        )}
        <p className="text-xs text-muted-foreground">{t("Empty rows are left out.")}</p>

        <TextAreaField name="problem" label={replacement ? "Description of problem" : "Reason for upgrade"} state={state}
          rows={3} maxLength={1000} required className="mt-2"
          placeholder={t(replacement ? "e.g. The charger stopped working and the laptop no longer charges." : "e.g. The laptop is too slow for the design software.")} />
      </section>

      <FormMessage state={state} />
      <div className="flex justify-end">
        <SubmitButton pendingText="Sending…">{t(replacement ? "Send replacement request" : "Send upgrade request")}</SubmitButton>
      </div>
    </form>
  );
}
