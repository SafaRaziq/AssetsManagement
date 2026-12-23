import Link from "next/link";
import { ItemRequestForm } from "@/components/item-requests/item-request-form";
import { BackLink } from "@/components/app/back-link";
import { Card, CardContent } from "@/components/ui/card";
import { fetchPickerAssets } from "@/lib/asset-picker";
import { getT } from "@/lib/i18n/server";
import { ITEM_REQUEST_FORMS, type ItemRequestKind } from "@/lib/item-requests";
import { requireOrg } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";
import { cn, isUuid } from "@/lib/utils";

export const metadata = { title: "New replacement / upgrade request" };

/**
 * /item-requests/new?kind=replacement|upgrade&asset=<id>
 * The asset list only offers assets WITH a holder: staff see (RLS) only the
 * assets they hold, Administrators / ICT Officers every held asset.
 */
export default async function NewItemRequestPage({ searchParams }: PageProps<"/item-requests/new">) {
  const params = await searchParams;
  const kind: ItemRequestKind = params.kind === "upgrade" ? "upgrade" : "replacement";
  const assetId = typeof params.asset === "string" && isUuid(params.asset) ? params.asset : undefined;
  const t = await getT();
  const { organization } = await requireOrg();
  const supabase = await createClient();
  const assets = (await fetchPickerAssets(supabase, organization.id)).filter((a) => a.employeeId);
  const form = ITEM_REQUEST_FORMS[kind];

  return (
    <div className="grid max-w-4xl gap-6">
      <BackLink href="/item-requests">{t("Replacement & upgrade requests")}</BackLink>
      <div>
        <h1 className="text-2xl font-semibold">{t(form.title)}</h1>
        <p className="text-muted-foreground">
          {t("Form {code}. After approval the ICT team does the work; then print the form for the signatures.", { code: form.code })}
        </p>
      </div>
      {/* Switch between the two forms (keeps the chosen asset). */}
      <div className="flex gap-2" role="tablist">
        {(["replacement", "upgrade"] as const).map((k) => (
          <Link key={k} role="tab" aria-selected={k === kind}
            href={`/item-requests/new?kind=${k}${assetId ? `&asset=${assetId}` : ""}`}
            className={cn("rounded-full border px-3 py-1 text-sm", k === kind ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
            {t(ITEM_REQUEST_FORMS[k].short)}
          </Link>
        ))}
      </div>
      <Card>
        <CardContent>
          {/* key: a new form (empty rows) when switching between replacement and upgrade. */}
          <ItemRequestForm key={kind} kind={kind} assets={assets} assetId={assetId} />
        </CardContent>
      </Card>
    </div>
  );
}
