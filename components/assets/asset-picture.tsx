import { Monitor, Printer } from "lucide-react";
import { SECTIONS, type AssetSection } from "@/lib/assets";
import { cn } from "@/lib/utils";

/**
 * The picture of an asset (lists, model folders, the asset page, Asset requests): its photo, or the photo
 * of another asset of the same model (chosen in the database:
 * asset_display_photo()). With no photo at all: a soft tile with an icon of its
 * category (laptop, desktop, car, ...), in the colour of its section.
 * Photos are shown whole (object-contain) on white, like a product picture.
 * Small thumbnails: pass e.g. className="size-10 p-0.5" iconClassName="size-5".
 */
export function AssetPicture({
  photoUrl, category, section, className, iconClassName,
}: {
  photoUrl: string | null | undefined;
  category: string | null | undefined;
  section: AssetSection | null | undefined;
  className?: string;
  iconClassName?: string;
}) {
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- signed URL that expires; no image optimizer needed
      <img src={photoUrl} alt="" className={cn("aspect-[4/3] w-full rounded-lg photo-paper object-contain p-2", className)} />
    );
  }
  const info = SECTIONS.find((s) => s.value === section);
  // A few categories have a better icon than their section's.
  const name = (category ?? "").toLowerCase();
  const Icon = name.includes("desktop") || name.includes("monitor") ? Monitor
    : name.includes("printer") ? Printer
    : info?.icon ?? Monitor;
  return (
    <div className={cn(
      "flex aspect-[4/3] w-full items-center justify-center rounded-lg bg-linear-to-br to-muted/40",
      info?.tint ?? "from-primary/15", className,
    )}>
      <Icon className={cn("size-14 text-foreground/35", iconClassName)} strokeWidth={1.25} aria-hidden />
    </div>
  );
}
