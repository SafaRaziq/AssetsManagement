import Link from "next/link";
import { Fragment } from "react";
import { Camera, Pencil } from "lucide-react";
import { deleteMaintenance } from "@/app/(app)/maintenance/actions";
import { DeleteButton } from "@/components/master-data/delete-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatMoney } from "@/lib/format";
import {
  MAINTENANCE_STATUS_COLORS, MAINTENANCE_STATUS_LABELS, MAINTENANCE_TYPE_LABELS,
  type MaintenanceStatus, type MaintenanceType,
} from "@/lib/maintenance";
import { cn } from "@/lib/utils";
import { Tr } from "@/components/i18n/tr";

/** One row of maintenance_records, with the asset joined in (for the list page). */
export type MaintenanceRow = {
  id: string;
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
  asset?: { id: string; asset_tag: string; name: string } | null;
  /** Number of photos of the work (Supabase returns a count as [{ count }]). */
  photos?: { count: number }[];
};

export function MaintenanceStatusBadge({ status }: { status: MaintenanceStatus }) {
  return (
    <Badge variant="outline" className={cn("border-transparent", MAINTENANCE_STATUS_COLORS[status])}>
      <Tr>{MAINTENANCE_STATUS_LABELS[status]}</Tr>
    </Badge>
  );
}

/**
 * Maintenance records as a table. Used on the Maintenance page (with the asset
 * column) and on an asset's page (without it). Edit / Delete buttons only
 * appear for the roles that may use them; the database checks again anyway.
 */
export function MaintenanceTable({ records, currency, showAsset = false, canEdit = false, canDelete = false, back }: {
  records: MaintenanceRow[];
  currency: string;
  showAsset?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  /** Where the edit form returns to: "list" (Maintenance page) or the asset page. */
  back?: "list";
}) {
  if (records.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground"><Tr>No maintenance recorded yet.</Tr></p>;
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {showAsset && <TableHead><Tr>Asset</Tr></TableHead>}
          <TableHead><Tr>Job</Tr></TableHead>
          <TableHead><Tr>Status</Tr></TableHead>
          <TableHead><Tr>Dates</Tr></TableHead>
          <TableHead className="text-right"><Tr>Cost</Tr></TableHead>
          <TableHead><Tr>Next due</Tr></TableHead>
          {(canEdit || canDelete) && <TableHead><span className="sr-only">Actions</span></TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {records.map((r) => (
          <TableRow key={r.id}>
            {showAsset && (
              <TableCell>
                {r.asset ? (
                  <Link href={`/assets/${r.asset.id}`} className="hover:underline">
                    <span className="block font-mono text-xs text-muted-foreground">{r.asset.asset_tag}</span>
                    {r.asset.name}
                  </Link>
                ) : "—"}
              </TableCell>
            )}
            <TableCell className="max-w-72 min-w-44 whitespace-normal">
              {/* The title opens the job's page with its Before / During / After photos. */}
              <Link href={`/maintenance/${r.id}${back ? `?back=${back}` : ""}`} className="font-medium text-primary hover:underline">
                {r.title}
              </Link>
              {(r.photos?.[0]?.count ?? 0) > 0 && (
                <span className="ml-2 inline-flex items-center gap-1 text-xs text-muted-foreground" title="Photos of the work">
                  <Camera className="size-3.5" /> {r.photos![0].count}
                </span>
              )}
              <span className="block text-xs text-muted-foreground">
                <Tr>{MAINTENANCE_TYPE_LABELS[r.type]}</Tr>{r.vendor && ` · ${r.vendor}`}
              </span>
              {r.description && <span className="mt-1 block text-xs text-muted-foreground">{r.description}</span>}
            </TableCell>
            <TableCell><MaintenanceStatusBadge status={r.status} /></TableCell>
            <TableCell className="text-sm whitespace-nowrap">
              <Dates row={r} />
            </TableCell>
            <TableCell className="text-right tabular-nums">{r.cost === null ? "—" : formatMoney(r.cost, currency)}</TableCell>
            <TableCell className="text-sm whitespace-nowrap">{formatDate(r.next_due_date)}</TableCell>
            {(canEdit || canDelete) && (
              <TableCell className="text-right">
                <div className="flex justify-end gap-1">
                  {canEdit && (
                    <Button size="sm" variant="ghost" asChild>
                      <Link href={`/maintenance/${r.id}/edit${back ? `?back=${back}` : ""}`}><Pencil /> <Tr>Edit</Tr></Link>
                    </Button>
                  )}
                  {canDelete && (
                    <DeleteButton action={deleteMaintenance.bind(null, r.id)}
                      confirmMessage={`Delete "${r.title}"? Only do this for records entered by mistake (otherwise set it to Cancelled).`} />
                  )}
                </div>
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Only the dates that are filled in, each with a small label. */
function Dates({ row }: { row: MaintenanceRow }) {
  const lines = [
    ["Planned", row.scheduled_date],
    ["Started", row.started_on],
    ["Finished", row.completed_on],
  ].filter(([, date]) => date);
  if (lines.length === 0) return <>—</>;
  // Two columns (label | date) and w-max: the cell is never narrower than its dates,
  // so they cannot run into the Cost column (the table scrolls sideways instead).
  return (
    <span className="grid w-max grid-cols-[auto_auto] gap-x-2 gap-y-0.5">
      {lines.map(([label, date]) => (
        <Fragment key={label}>
          <span className="text-muted-foreground"><Tr>{label as string}</Tr></span>
          <span>{formatDate(date)}</span>
        </Fragment>
      ))}
    </span>
  );
}
