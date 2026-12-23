import Link from "next/link";
import { History } from "lucide-react";
import { AuditEntry } from "@/components/audit/audit-entry";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { resolveNames } from "@/lib/audit-log";
import { getT } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";

/** Lines shown on the asset page; the rest is one click away in the audit log. */
const SHOWN = 8;

/**
 * "Change history" card on the asset page: the latest audit log lines about
 * this asset (also its maintenance jobs, requests, returns and disposals).
 * The page only shows it to Administrators and Auditors; RLS on audit_log
 * would return nothing to anyone else anyway.
 *
 * An async Server Component: it loads its own data, so the asset page stays simple.
 */
export async function AssetChangeHistory({ assetId }: { assetId: string }) {
  const t = await getT();
  const supabase = await createClient();
  const { data: rows, count } = await supabase
    .from("audit_log")
    .select("*", { count: "exact" })
    .eq("asset_id", assetId)
    .order("occurred_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(SHOWN);
  const names = await resolveNames(supabase, rows ?? []);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2"><History className="size-4" /> {t("Change history")}</CardTitle>
        {(count ?? 0) > 0 && (
          <Link href={`/settings/audit-log?asset=${assetId}`} className="text-sm text-primary hover:underline">
            {t("See all {n} in the audit log", { n: count ?? 0 })}
          </Link>
        )}
      </CardHeader>
      <CardContent className="divide-y">
        {(rows ?? []).length === 0 && <p className="text-sm text-muted-foreground">{t("No changes recorded yet.")}</p>}
        {(rows ?? []).map((row) => <AuditEntry key={row.id} row={row} names={names} t={t} showRecord={row.table_name !== "assets"} />)}
      </CardContent>
    </Card>
  );
}
