import { ArrowRight } from "lucide-react";
import { ACTION_LABELS, ACTION_STYLES, actorText, changeList, TABLE_LABELS, type AuditRow } from "@/lib/audit-log";
import { formatDateTime } from "@/lib/format";
import type { TFunction } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** How many changed fields are shown before "Show all". */
const SHORT = 3;

/**
 * One line of the audit log: when, who, what, and the changed fields
 * ("Status: In use → Damaged"). Long changes fold away in a <details>
 * element (built into the browser, no JavaScript needed).
 * Used on /settings/audit-log and in the asset page's "Change history" card.
 */
export function AuditEntry({ row, names, t, showRecord = true }: {
  row: AuditRow;
  names: Map<string, string>;
  t: TFunction;
  /** false on the asset page (the asset is already known there). */
  showRecord?: boolean;
}) {
  const changes = changeList(row, names);
  const isUpdate = row.action === "update";
  const line = (c: (typeof changes)[number]) => (
    <li key={c.key} className="flex flex-wrap items-baseline gap-x-1.5 break-words">
      <span className="text-muted-foreground">{t(c.label)}:</span>
      {isUpdate ? (
        <>
          <span className="line-through decoration-muted-foreground/50">{c.before}</span>
          <ArrowRight className="size-3 shrink-0 self-center text-muted-foreground" aria-label={t("changed to")} />
          <span className="font-medium">{c.after}</span>
        </>
      ) : (
        <span>{c.after ?? c.before}</span>
      )}
    </li>
  );

  return (
    <div className="grid gap-1.5 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <div className="text-xs text-muted-foreground">
        <time dateTime={row.occurred_at}>{formatDateTime(row.occurred_at)}</time>
        <p className="mt-0.5 font-medium text-foreground">{actorText(row) === "System" ? t("System") : actorText(row)}</p>
      </div>
      <div className="min-w-0 text-sm">
        <p className="flex flex-wrap items-center gap-2">
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", ACTION_STYLES[row.action])}>
            {t(ACTION_LABELS[row.action] ?? row.action)}
          </span>
          <span className="text-muted-foreground">{t(TABLE_LABELS[row.table_name] ?? row.table_name)}</span>
          {showRecord && row.record_label && <span className="font-medium">{row.record_label}</span>}
        </p>
        {changes.length > 0 && (
          <>
            <ul className="mt-1.5 grid gap-0.5 text-xs">{changes.slice(0, SHORT).map(line)}</ul>
            {changes.length > SHORT && (
              <details className="mt-1 text-xs">
                <summary className="cursor-pointer text-primary hover:underline">
                  {t("Show {n} more", { n: changes.length - SHORT })}
                </summary>
                <ul className="mt-1 grid gap-0.5">{changes.slice(SHORT).map(line)}</ul>
              </details>
            )}
          </>
        )}
      </div>
    </div>
  );
}
