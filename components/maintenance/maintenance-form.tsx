"use client";

import { useActionState, useState } from "react";
import { saveMaintenance } from "@/app/(app)/maintenance/actions";
import { AssetPicker } from "@/components/assets/asset-picker";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { StepForm } from "@/components/forms/step-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { useT } from "@/components/i18n/language-provider";
import { TextAreaField, TextField, selectClass } from "@/components/master-data/fields";
import type { PickerAsset } from "@/lib/asset-picker";
import { Label } from "@/components/ui/label";
import {
  MAINTENANCE_STATUSES, MAINTENANCE_STATUS_LABELS, MAINTENANCE_TYPES, MAINTENANCE_TYPE_LABELS,
  todayIso, type MaintenanceStatus, type MaintenanceType,
} from "@/lib/maintenance";

type Option = { value: string; label: string };

/** The values of an existing record (when editing). */
export type MaintenanceValues = {
  id: string;
  asset_id: string;
  type: MaintenanceType;
  status: MaintenanceStatus;
  title: string;
  description: string | null;
  vendor: string | null;
  cost: number | null;
  scheduled_date: string | null;
  started_on: string | null;
  completed_on: string | null;
  next_due_date: string | null;
};

type Props = {
  /** Assets to choose from (only when creating without a fixed asset). */
  assets: PickerAsset[];
  /** The asset is already known (opened from an asset's page, or editing). */
  fixedAsset?: Option;
  record?: MaintenanceValues;
  currency: string;
  /** "list" = go back to the Maintenance page after saving, otherwise to the asset. */
  back?: "list";
  /** Type of a NEW record (a "Service due" reminder opens the form as a scheduled service). */
  defaultType?: MaintenanceType;
};

/**
 * Form to record a repair or a scheduled service, or to update one later, in 3
 * small steps (Asset & type → The work → Dates; components/forms/step-form.tsx)
 * (e.g. Scheduled -> In progress -> Completed, and fill in the cost).
 * The date fields that matter depend on the type and status, so we keep those
 * two in React state and show only the useful fields.
 */
export function MaintenanceForm({ assets, fixedAsset, record, currency, back, defaultType = "repair" }: Props) {
  const t = useT();
  const [state, formAction] = useActionState(saveMaintenance, undefined);
  const v = (name: string, fallback: string | null | undefined) => state?.values?.[name] ?? fallback ?? "";

  // Type and status decide which date fields are shown, so React keeps track of them.
  const [type, setType] = useState<MaintenanceType>(record?.type ?? defaultType);
  const [status, setStatus] = useState<MaintenanceStatus>(record?.status ?? "scheduled");
  const today = todayIso();

  return (
    <StepForm
      action={formAction}
      state={state}
      // Editing: Save is on every step (e.g. only the status changes to Completed).
      submitOnEveryStep={Boolean(record)}
      before={<>
        <FormMessage state={state} />
        <input type="hidden" name="id" value={record?.id ?? ""} />
        <input type="hidden" name="back" value={back ?? ""} />
      </>}
      submit={<SubmitButton pendingText="Saving…">{record ? "Save changes" : "Save maintenance record"}</SubmitButton>}
      steps={[
        {
          title: "Asset & type",
          description: <>
            {t("Which asset, and is it a repair or a scheduled service?")}{" "}
            {t("While a job is In progress, the asset is shown as \"Under maintenance\".")}
          </>,
          fields: ["assetId", "type", "status"],
          content: <div className="grid items-start gap-4 sm:grid-cols-2">
          {fixedAsset ? (
            <div className="grid gap-2 sm:col-span-2">
              <Label>Asset</Label>
              <p className="text-sm">{fixedAsset.label}</p>
              <input type="hidden" name="assetId" value={fixedAsset.value} />
            </div>
          ) : (
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="f-assetId">Asset</Label>
              {/* Category first, then type to search (components/assets/asset-picker.tsx).
                  key: after an error the picker starts again with the asset that was sent. */}
              <AssetPicker key={v("assetId", "")} assets={assets} required defaultValue={v("assetId", "")} />
              <FieldError state={state} name="assetId" />
            </div>
          )}

          <div className="grid gap-2">
            <Label htmlFor="f-type">Type</Label>
            <select key={`type-${type}`} id="f-type" name="type" defaultValue={type} className={selectClass}
              onChange={(e) => setType(e.target.value as MaintenanceType)}>
              {MAINTENANCE_TYPES.map((t) => <option key={t} value={t}>{MAINTENANCE_TYPE_LABELS[t]}</option>)}
            </select>
            <FieldError state={state} name="type" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="f-status">Status</Label>
            <select key={`status-${status}`} id="f-status" name="status" defaultValue={status} className={selectClass}
              onChange={(e) => setStatus(e.target.value as MaintenanceStatus)}>
              {MAINTENANCE_STATUSES.map((s) => <option key={s} value={s}>{MAINTENANCE_STATUS_LABELS[s]}</option>)}
            </select>
            <FieldError state={state} name="status" />
          </div>

          </div>,
        },
        {
          title: "The work",
          description: t("What is done, by whom and for how much. Only the first field is required."),
          fields: ["title", "vendor", "cost", "description"],
          content: <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextField name="title" label="What is done" state={state} defaultValue={record?.title ?? ""} required
            maxLength={200} className="sm:col-span-2"
            placeholder={type === "scheduled" ? "e.g. Annual service, 10,000 km service" : "e.g. Keyboard replacement, screen repair"} />
          <TextField name="vendor" label="Vendor / workshop (optional)" state={state} defaultValue={record?.vendor ?? ""}
            maxLength={200} placeholder="e.g. Tech Dynamic Sdn Bhd" />
          <TextField name="cost" label={`Cost in ${currency} (optional)`} state={state} inputMode="decimal"
            defaultValue={record?.cost === null || record?.cost === undefined ? "" : String(record.cost)}
            placeholder="e.g. 180.00" />
          <TextAreaField name="description" label="Details (optional)" state={state} className="sm:col-span-2"
            defaultValue={record?.description ?? ""} maxLength={2000}
            placeholder="What was wrong, what was replaced, warranty claim number…" />
          </div>,
        },
        {
          title: "Dates",
          description: t("Only the dates that fit the type and status are shown."),
          fields: ["scheduledDate", "startedOn", "completedOn", "nextDueDate"],
          content: <div className="grid items-start gap-4 sm:grid-cols-2">
          {type === "scheduled" && (
            <TextField name="scheduledDate" label="Planned date" type="date" state={state} required
              defaultValue={record?.scheduled_date ?? ""} />
          )}
          {status !== "scheduled" && status !== "cancelled" && (
            <TextField name="startedOn" label="Started on" type="date" state={state} max={today}
              defaultValue={record?.started_on ?? (status === "in_progress" ? today : "")}
              hint={status === "in_progress" ? "Empty = today" : undefined} />
          )}
          {status === "completed" && (
            <TextField name="completedOn" label="Finished on" type="date" state={state} required max={today}
              defaultValue={record?.completed_on ?? today} />
          )}
          <TextField name="nextDueDate" label="Next service due (optional)" type="date" state={state}
            defaultValue={record?.next_due_date ?? ""}
            hint="A reminder on the Maintenance page, e.g. one year after this service." />
          </div>,
        },
      ]}
    />
  );
}
