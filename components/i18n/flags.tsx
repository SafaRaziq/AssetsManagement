import { cn } from "@/lib/utils";

/**
 * Two small flags for the language button, drawn as SVG.
 * (Flag emoji are not used: Windows shows them as the letters "MY" / "US".)
 * Both flags are 2:1, so they line up at the same size.
 */

/** The 14 points of the Malaysian star, worked out once: 28 corners, outer/inner radius. */
const STAR = Array.from({ length: 28 }, (_, i) => {
  const r = i % 2 === 0 ? 2.4 : 1.05;
  const angle = (Math.PI * i) / 14 - Math.PI / 2; // start at the top
  return `${(10.3 + r * Math.cos(angle)).toFixed(2)},${(4 + r * Math.sin(angle)).toFixed(2)}`;
}).join(" ");

/** Malaysia (Jalur Gemilang): 14 red and white stripes, blue corner, yellow moon and star. */
export function MalaysiaFlag({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 14" className={cn("h-3.5 w-7 rounded-[2px] ring-1 ring-black/10", className)} aria-hidden>
      <rect width="28" height="14" fill="#fff" />
      {/* 7 red stripes: 1st, 3rd, 5th ... (each stripe is 1 unit high) */}
      {Array.from({ length: 7 }, (_, i) => <rect key={i} y={i * 2} width="28" height="1" fill="#cc0001" />)}
      <rect width="14" height="8" fill="#010066" />
      {/* Crescent = yellow circle with a blue circle on top, a little to the right */}
      <circle cx="5.4" cy="4" r="3.1" fill="#fc0" />
      <circle cx="6.3" cy="4" r="2.6" fill="#010066" />
      <polygon points={STAR} fill="#fc0" />
    </svg>
  );
}

/** United States: 13 red and white stripes and a blue corner with stars.
 *  At this tiny size the 50 stars are drawn as a neat grid of white dots. */
const STRIPE = 14 / 13; // 13 stripes share the 14-unit height
export function UsFlag({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 14" className={cn("h-3.5 w-7 rounded-[2px] ring-1 ring-black/10", className)} aria-hidden>
      <rect width="28" height="14" fill="#fff" />
      {/* 7 red stripes: 1st, 3rd, 5th ... 13th */}
      {Array.from({ length: 7 }, (_, i) => <rect key={i} y={i * 2 * STRIPE} width="28" height={STRIPE} fill="#b22234" />)}
      {/* blue corner over the top 7 stripes */}
      <rect width="11.2" height={7 * STRIPE} fill="#3c3b6e" />
      {/* stars: 5 columns x 4 rows of white dots */}
      {Array.from({ length: 20 }, (_, i) => (
        <circle key={i} cx={1.3 + (i % 5) * 2.15} cy={1.1 + Math.floor(i / 5) * 1.85} r="0.45" fill="#fff" />
      ))}
    </svg>
  );
}
