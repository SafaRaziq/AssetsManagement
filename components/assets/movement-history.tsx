"use client";

import Link from "next/link";
import { useT } from "@/components/i18n/language-provider";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { holderLabel } from "@/lib/assets";
import { formatDate } from "@/lib/format";

/** One row of asset_movements, with names already joined in. */
export type Movement = {
  id: string;
  moved_at: string;
  reason: string | null;
  from_location_id: string | null;
  to_location_id: string | null;
  from_employee: { full_name: string } | null;
  to_employee: { full_name: string } | null;
  /** A department held it before / after the move (shared asset). */
  from_department?: { name: string } | null;
  to_department?: { name: string } | null;
  mover: { full_name: string } | null;
  asset?: { id: string; asset_tag: string; name: string } | null;
};

/**
 * Relocation history as a table: date, (asset), holder (from / to),
 * location (from / to), reason, recorded by. "Store" = nobody held it.
 * The holder is a person or a department ("Administration (shared)").
 */
export function MovementHistory({ movements, locationPath, showAsset = false }: {
  movements: Movement[];
  /** location id -> "HQ › Klang" */
  locationPath: Map<string, string>;
  showAsset?: boolean;
}) {
  const t = useT();
  if (movements.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{t("No relocations recorded yet.")}</p>;
  }
  const place = (id: string | null) => (id ? locationPath.get(id) ?? "—" : "—");

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("Date")}</TableHead>
          {showAsset && <TableHead>{t("Asset")}</TableHead>}
          <TableHead>{t("Holder")}</TableHead>
          <TableHead>{t("Location")}</TableHead>
          <TableHead>{t("Reason")}</TableHead>
          <TableHead>{t("By")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {movements.map((m) => (
          <TableRow key={m.id}>
            <TableCell className="whitespace-nowrap">{formatDate(m.moved_at)}</TableCell>
            {showAsset && (
              <TableCell>
                {m.asset ? (
                  <Link href={`/assets/${m.asset.id}`} className="hover:underline">
                    <span className="font-mono text-xs">{m.asset.asset_tag}</span> {m.asset.name}
                  </Link>
                ) : "—"}
              </TableCell>
            )}
            <TableCell><FromTo from={holderLabel(m.from_employee, m.from_department, t) ?? t("Store")}
              to={holderLabel(m.to_employee, m.to_department, t) ?? t("Store")} /></TableCell>
            <TableCell><FromTo from={place(m.from_location_id)} to={place(m.to_location_id)} /></TableCell>
            <TableCell className="max-w-56 text-sm whitespace-normal">{m.reason ? t(m.reason) : "—"}</TableCell>
            <TableCell className="text-sm text-muted-foreground">{m.mover?.full_name ?? "—"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function FromTo({ from, to }: { from: string; to: string }) {
  const t = useT();
  if (from === to) return <span className="text-sm">{to} <span className="text-muted-foreground">{t("(no change)")}</span></span>;
  // Two labelled lines instead of an arrow: easier to read and prints cleanly.
  return (
    <dl className="grid min-w-44 grid-cols-[auto_1fr] items-baseline gap-x-2 pr-4 text-sm whitespace-normal">
      <dt className="text-[11px] font-medium uppercase text-muted-foreground">{t("From")}</dt>
      <dd className="text-muted-foreground">{from}</dd>
      <dt className="text-[11px] font-medium uppercase text-muted-foreground">{t("To")}</dt>
      <dd className="font-medium">{to}</dd>
    </dl>
  );
}
