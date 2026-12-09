import "server-only";
// "bwip-js/node": the Node.js build (this file only runs on the server).
import bwipjs from "bwip-js/node";
import { siteUrl } from "@/lib/site";

/**
 * Asset labels (stickers): QR code labels and serial-number barcode stickers.
 * Used by the print page app/print/labels/page.tsx.
 *
 * The codes are drawn on the SERVER by bwip-js as SVG (a vector picture), so
 * they print sharp at any size and the browser needs no extra JavaScript.
 */

/** What kind of sticker to print. */
export const LABEL_TYPES = {
  qr: "QR code label",
  serial: "Serial number sticker (barcode)",
} as const;
export type LabelType = keyof typeof LABEL_TYPES;

/** What the QR code contains. */
export const QR_CONTENTS = {
  details: "Asset details + link",
  link: "Link only (smaller, scans faster)",
} as const;
export type QrContent = keyof typeof QR_CONTENTS;

/**
 * Sticker sizes in millimetres. Common sizes for label printers (Brother, Zebra,
 * Dymo ...) and A4 sticker sheets. To add a size, add a line here.
 */
export const LABEL_SIZES = {
  small: { label: "Small · 50 × 25 mm", width: 50, height: 25 },
  medium: { label: "Medium · 70 × 35 mm", width: 70, height: 35 },
  large: { label: "Large · 100 × 50 mm", width: 100, height: 50 },
} as const;
export type LabelSize = keyof typeof LABEL_SIZES;

/** How the stickers are laid out on paper. */
export const LABEL_LAYOUTS = {
  sheet: "A4 sticker sheet",
  roll: "Label printer (one label per page)",
} as const;
export type LabelLayout = keyof typeof LABEL_LAYOUTS;

/** The asset fields a label needs. */
export type LabelAsset = {
  id: string;
  asset_tag: string;
  old_tag: string | null;
  name: string;
  serial_number: string | null;
};

/** Link to the asset's page. Scanning the QR code opens it (after logging in). */
export function assetUrl(id: string): string {
  return siteUrl(`/assets/${id}`);
}

/**
 * The text stored inside the QR code. With "details", any phone camera shows the
 * asset tag, name, serial number and company tag, even without logging in; the
 * link on the last line opens the full record in the system.
 */
export function qrText(asset: LabelAsset, companyName: string, content: QrContent): string {
  if (content === "link") return assetUrl(asset.id);
  return [
    `${companyName} asset`,
    `Tag: ${asset.asset_tag}`,
    `Name: ${asset.name}`,
    asset.serial_number && `S/N: ${asset.serial_number}`,
    asset.old_tag && `Company tag: ${asset.old_tag}`,
    assetUrl(asset.id),
  ].filter(Boolean).join("\n");
}

/** QR code picture as a data URL, ready for <img src=...>. */
export function qrImage(text: string): string {
  // bwip-js uses error correction level "M" by default: the code still scans
  // when about 15% of it is scratched or dirty.
  return toDataUrl(bwipjs.toSVG({ bcid: "qrcode", text }));
}

/** Code 128 barcode picture (the usual barcode for serial numbers) as a data URL. */
export function barcodeImage(text: string): string {
  return toDataUrl(bwipjs.toSVG({ bcid: "code128", text, height: 12 }));
}

function toDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** Read one option from the URL; anything unknown gives `fallback` (default: the first option). */
export function pickOption<T extends string>(value: unknown, allowed: Record<T, unknown>, fallback?: T): T {
  const keys = Object.keys(allowed) as T[];
  return typeof value === "string" && keys.includes(value as T) ? (value as T) : (fallback ?? keys[0]);
}
