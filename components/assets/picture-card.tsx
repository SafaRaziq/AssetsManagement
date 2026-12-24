import Link from "next/link";
import { FolderOpen } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A folder shown as a picture card, in the same style as the brand cards on
 * Master data → Brands & models: the picture big on white "photo paper", a dark
 * fade at the bottom with the name, a detail line and the number of assets.
 * Every card has the same height (h-60), whatever the picture.
 *
 * Used for the brand folders of a category (picture = brand logo) and the model
 * cards of a brand folder (picture = a photo of that model).
 * Without a picture: the first letter in the section colour (`tile`), or a grey
 * open folder when `muted` (e.g. "No brand").
 */
export function PictureCard({ href, name, detail, count, pictureUrl, tile, muted = false, className }: {
  href: string;
  name: string;
  /** e.g. "3 models · 12 in use" */
  detail: string;
  count: number;
  pictureUrl?: string;
  /** Classes of the section colour, e.g. "bg-sky-600 text-white" (letter shown when there is no picture). */
  tile: string;
  muted?: boolean;
  className?: string;
}) {
  return (
    <Link href={href}
      className={cn(
        "group relative block h-60 overflow-hidden rounded-2xl border bg-card shadow-sm transition duration-300",
        "hover:-translate-y-1 hover:shadow-xl focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
        className,
      )}>
      {/* The picture area (pb-20 keeps the picture above the fade). */}
      <div className="photo-paper flex h-full items-center justify-center bg-linear-to-b from-white via-white to-slate-100 px-8 pt-6 pb-20">
        {pictureUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed Storage URL that expires
          <img src={pictureUrl} alt="" loading="lazy"
            className="max-h-28 max-w-[80%] object-contain transition-transform duration-500 ease-out group-hover:scale-110" />
        ) : muted ? (
          <FolderOpen className="size-20 text-slate-300 transition-transform duration-500 group-hover:scale-110" />
        ) : (
          <span className={cn("flex size-20 items-center justify-center rounded-3xl text-4xl font-bold shadow-lg transition-transform duration-500 group-hover:scale-110", tile)}>
            {name.charAt(0).toUpperCase()}
          </span>
        )}
      </div>

      {/* The bottom fade shadow with the name on it. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 text-white">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold drop-shadow-sm">{name}</p>
          <p className="truncate text-xs text-white/80">{detail}</p>
        </div>
        <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-0.5 text-sm font-semibold tabular-nums backdrop-blur-sm">{count}</span>
      </div>
    </Link>
  );
}
