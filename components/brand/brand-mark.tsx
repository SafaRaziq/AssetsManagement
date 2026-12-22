import { cn } from "@/lib/utils";

/**
 * The logo: a "connected N". Two nodes (the dots) joined by the diagonal of
 * the N: a nexus is a connection point, the place where things meet. Here it
 * is where every asset, person and place meet.
 * Drawn as SVG so it is sharp at any size; it sits on the company colour
 * (bg-primary) with a soft shine. Used in the sidebar, the landing page, the
 * login pages and the footer. To change the logo everywhere, change it here
 * (and app/icon.svg, the browser tab icon).
 */
export function BrandMark({ large = false, className }: { large?: boolean; className?: string }) {
  return (
    <span className={cn(
      "relative flex shrink-0 items-center justify-center overflow-hidden bg-primary text-primary-foreground",
      large ? "size-10 rounded-xl shadow-lg" : "size-8 rounded-lg",
      className,
    )}>
      {/* soft shine in the top-left corner */}
      <span aria-hidden className="absolute inset-0 bg-linear-to-br from-white/30 via-transparent to-black/15" />
      <NexusGlyph className={cn("relative", large ? "size-6" : "size-5")} />
    </span>
  );
}

/** Just the drawing (white on whatever is behind it). */
export function NexusGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      {/* the N: up, diagonal, up */}
      <path d="M6 18V6l12 12V6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      {/* the two connected nodes */}
      <circle cx="6" cy="6" r="2.6" fill="currentColor" />
      <circle cx="18" cy="18" r="2.6" fill="currentColor" />
      {/* the two open ends: small rings */}
      <circle cx="6" cy="18" r="1.6" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.8" />
      <circle cx="18" cy="6" r="1.6" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.8" />
    </svg>
  );
}
