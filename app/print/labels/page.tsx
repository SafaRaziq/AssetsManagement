import Link from "next/link";
import { AssetLabel } from "@/components/labels/asset-label";
import { LabelToolbar } from "@/components/labels/label-toolbar";
import { Button } from "@/components/ui/button";
import { requireAssetManager } from "@/lib/asset-pages";
import { brandStyle } from "@/lib/brand-color";
import {
  LABEL_LAYOUTS, LABEL_SIZES, LABEL_TYPES, QR_CONTENTS, pickOption, type LabelAsset,
} from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Print labels" };

/** At most this many labels in one print job (keeps the page fast). */
const MAX_LABELS = 300;

/**
 * Print page for asset stickers: /print/labels?ids=<id>&ids=<id>&type=qr&size=medium&layout=sheet
 * It lives outside the (app) folder, so the sidebar and top bar are not around it.
 * Administrator and ICT Officer only (others get 404).
 *
 * How printing works: the labels are drawn at their real size in mm. The <style>
 * below tells the printer the paper size (@page): an A4 sheet, or exactly one
 * label per page for a label printer. Everything marked print:hidden is left out.
 */
export default async function PrintLabelsPage({ searchParams }: PageProps<"/print/labels">) {
  const t = await getT(); // English / Malay (lib/i18n)
  const { organization } = await requireAssetManager();
  const params = await searchParams;

  // ?ids=a&ids=b gives an array, ?ids=a a string: handle both, drop anything odd.
  const rawIds = ([] as string[]).concat(params.ids ?? []);
  const ids = [...new Set(rawIds.filter(isUuid))].slice(0, MAX_LABELS);

  const type = pickOption(params.type, LABEL_TYPES);
  // Medium by default: big enough for a QR code full of details to scan easily.
  const sizeKey = pickOption(params.size, LABEL_SIZES, "medium");
  const layout = pickOption(params.layout, LABEL_LAYOUTS);
  const content = pickOption(params.content, QR_CONTENTS);
  const size = LABEL_SIZES[sizeKey];

  const supabase = await createClient();
  const { data } = ids.length
    ? await supabase.from("assets").select("id, asset_tag, old_tag, name, serial_number")
        .eq("organization_id", organization.id).in("id", ids)
    : { data: [] as LabelAsset[] };
  // Keep the order in which the assets were chosen.
  const byId = new Map((data ?? []).map((a) => [a.id, a]));
  const assets = ids.map((id) => byId.get(id)).filter((a): a is LabelAsset => Boolean(a));

  const back = ids.length === 1 ? { href: `/assets/${ids[0]}`, label: "Back to asset" } : { href: "/assets", label: "All assets" };

  // Paper size for the printer. No "<" or ">" in here: React writes this text into the page as-is.
  const pageCss = layout === "roll"
    ? `@page { size: ${size.width}mm ${size.height}mm; margin: 0; }
       @media print { .label-slot { break-after: page; } }`
    : `@page { size: A4; margin: 10mm; }
       @media print { .label-slot { break-inside: avoid; } }`;

  return (
    // brand-scope: company colour for the buttons, like inside the app.
    <div style={brandStyle(organization.brand_color)} className="brand-scope flex min-h-screen flex-col bg-muted/40 print:bg-white">
      <style>{pageCss}</style>
      <LabelToolbar
        ids={ids}
        count={assets.length}
        backHref={back.href}
        backLabel={t(back.label)}
        choices={[
          { name: "type", label: "Sticker", value: type, options: LABEL_TYPES },
          { name: "size", label: "Size", value: sizeKey, options: Object.fromEntries(Object.entries(LABEL_SIZES).map(([k, v]) => [k, v.label])) },
          { name: "layout", label: "Printer", value: layout, options: LABEL_LAYOUTS },
          ...(type === "qr" ? [{ name: "content", label: "QR code contains", value: content, options: QR_CONTENTS }] : []),
        ]}
      />

      {assets.length === 0 ? (
        <div className="m-auto grid gap-3 p-6 text-center">
          <p className="text-muted-foreground">{t("No assets chosen. Tick assets in the list first, or open an asset and press Print label.")}</p>
          <Button asChild variant="outline" className="mx-auto"><Link href="/assets">{t("Go to All assets")}</Link></Button>
        </div>
      ) : (
        // On screen: shown 1.5 × bigger so small text is easy to check, with a dashed outline
        // where the sticker will be cut. On paper: real size, no outline ([zoom:1]).
        <div className={layout === "roll"
          ? "flex flex-col items-center gap-4 p-6 [zoom:1.5] print:block print:p-0 print:[zoom:1]"
          : "flex flex-wrap content-start gap-[3mm] p-6 [zoom:1.5] print:p-0 print:[zoom:1]"}>
          {assets.map((a) => (
            <div key={a.id} className="label-slot shadow-sm outline-1 outline-muted-foreground/40 outline-dashed print:shadow-none print:outline-none">
              <AssetLabel asset={a} companyName={organization.name} type={type} content={content}
                width={size.width} height={size.height} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
