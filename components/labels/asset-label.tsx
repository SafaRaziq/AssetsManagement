import type { CSSProperties } from "react";
import { barcodeImage, qrImage, qrText, type LabelAsset, type LabelType, type QrContent } from "@/lib/labels";

/**
 * One sticker, drawn at its real size in millimetres (e.g. 70 × 35 mm).
 * Always black on white (also in dark mode): it is meant for paper.
 *
 * --u is the "scale unit": 1 for a 25 mm high label, 1.4 for 35 mm, 2 for 50 mm.
 * All font sizes are multiplied by it, so one design fits every label size.
 */
export function AssetLabel({ asset, companyName, type, content, width, height }: {
  asset: LabelAsset;
  companyName: string;
  type: LabelType;
  content: QrContent;
  width: number;
  height: number;
}) {
  const size = (mm: number) => `calc(var(--u) * ${mm}mm)`;
  // The padding keeps the print away from the sticker's cut edge.
  const style = { width: `${width}mm`, height: `${height}mm`, "--u": height / 25, padding: size(1.6) } as CSSProperties;

  if (type === "serial") {
    // No serial number: the barcode holds the asset tag instead, and says so.
    const code = asset.serial_number || asset.asset_tag;
    return (
      <div style={style} className="flex flex-col justify-between overflow-hidden bg-white text-black">
        <div className="flex items-baseline justify-between gap-2" style={{ fontSize: size(2.1) }}>
          <span className="font-semibold uppercase">{asset.serial_number ? "Serial number" : "Asset tag (no S/N)"}</span>
          <span className="truncate">{companyName}</span>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG barcode, not a photo */}
        <img src={barcodeImage(code)} alt={`Barcode ${code}`} className="w-full object-fill" style={{ height: size(9.5) }} />
        <p className="text-center font-mono font-bold tracking-wider" style={{ fontSize: size(3.4) }}>{code}</p>
        <p className="truncate" style={{ fontSize: size(2.1) }}>
          <span className="font-mono font-semibold">{asset.asset_tag}</span> · {asset.name}
        </p>
      </div>
    );
  }

  return (
    <div style={style} className="flex items-center gap-[2mm] overflow-hidden bg-white text-black">
      {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG QR code, not a photo */}
      <img src={qrImage(qrText(asset, companyName, content))} alt={`QR code for ${asset.asset_tag}`}
        className="aspect-square h-full shrink-0" />
      <div className="grid min-w-0 gap-[0.6mm] leading-tight">
        <p className="truncate font-semibold uppercase" style={{ fontSize: size(1.9) }}>{companyName}</p>
        <p className="font-mono font-bold" style={{ fontSize: size(3.4) }}>{asset.asset_tag}</p>
        <p className="line-clamp-2" style={{ fontSize: size(2.3) }}>{asset.name}</p>
        {asset.serial_number && (
          <p className="truncate font-mono" style={{ fontSize: size(2) }}>S/N {asset.serial_number}</p>
        )}
        {asset.old_tag && <p className="truncate font-mono" style={{ fontSize: size(2) }}>{asset.old_tag}</p>}
      </div>
    </div>
  );
}
