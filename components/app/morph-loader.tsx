import { cn } from "@/lib/utils";

/**
 * Shape-morph loading animation: ONE shape that smoothly changes from a circle
 * into a cookie, a pentagon, a clover, a burst and a pill (and back), turning
 * a little at every step. It is drawn in the company colour (bg-primary), or in
 * the text colour inside a button (tone="current").
 *
 * How the morph works (pure CSS, no library):
 *   - Every shape is a polygon with the SAME number of corners (POINTS). A
 *     circle is just a polygon whose corners are all at the same distance.
 *   - Each shape is described by a small function: "how far from the centre
 *     is the edge at this angle?" (1 = the edge of the box).
 *   - The CSS animation goes from one clip-path polygon to the next. Because
 *     the corner count is the same, the browser can blend them: corner 1 of
 *     the circle slides to corner 1 of the cookie, and so on.
 * The keyframes are built once, below, and added to the page with one <style>
 * tag (React puts it in <head> only once, however many loaders are shown).
 */

const POINTS = 48;
const TAU = Math.PI * 2;
const TOP = -Math.PI / 2; // start at 12 o'clock, so the shapes stand upright

/** Triangle wave: 1 at whole numbers, -1 halfway between (for the pointy burst). */
const triangle = (t: number) => 4 * Math.abs(t - Math.floor(t) - 0.5) - 1;

/** Distance to the edge of a regular polygon with n corners (corner at the top). */
function polygonEdge(n: number, angle: number) {
  const side = TAU / n;
  const x = (((angle - TOP) % side) + side) % side;
  return Math.cos(Math.PI / n) / Math.cos(x - Math.PI / n);
}

/** The shapes, in the order they appear. Each returns the edge distance at an angle. */
const SHAPES: { name: string; edge: (angle: number) => number }[] = [
  { name: "circle", edge: () => 1 },
  { name: "cookie", edge: (a) => 0.9 + 0.1 * Math.cos(8 * (a - TOP)) },
  { name: "pentagon", edge: (a) => 0.8 * polygonEdge(5, a) + 0.2 },
  { name: "clover", edge: (a) => 0.78 + 0.22 * Math.cos(4 * (a - TOP)) },
  { name: "burst", edge: (a) => 0.82 + 0.18 * triangle((8 * (a - TOP)) / TAU) },
  { name: "pill", edge: (a) => 1 / Math.hypot(Math.cos(a), Math.sin(a) / 0.7) },
];

/** One shape as a CSS clip-path: polygon(x% y%, ...), scaled so it fills the box. */
function clipPath(edge: (angle: number) => number) {
  const angles = Array.from({ length: POINTS }, (_, i) => TOP + (i * TAU) / POINTS);
  const largest = Math.max(...angles.map(edge));
  const corners = angles.map((a) => {
    const r = (edge(a) / largest) * 50; // 50% = from the centre to the edge of the box
    return `${(50 + r * Math.cos(a)).toFixed(1)}% ${(50 + r * Math.sin(a)).toFixed(1)}%`;
  });
  return `polygon(${corners.join(",")})`;
}

/** Keyframes: each step morphs into the next shape and turns 120° (6 steps = 2 full turns). */
const stops = [...SHAPES, SHAPES[0]].map((shape, i, all) => {
  const at = ((i / (all.length - 1)) * 100).toFixed(3);
  return `${at}%{clip-path:${clipPath(shape.edge)};transform:rotate(${i * 120}deg)}`;
});

const CSS = `
@keyframes morph-loader{${stops.join("")}}
@keyframes morph-loader-appear{from{opacity:0;transform:scale(.6)}}
@keyframes morph-loader-pulse{50%{opacity:.4}}
.morph-loader-shape{animation:morph-loader 3.9s cubic-bezier(.65,0,.35,1) infinite}
.morph-loader-appear{animation:morph-loader-appear .25s ease-out .15s both}
@media (prefers-reduced-motion:reduce){
  .morph-loader-shape{animation:morph-loader-pulse 1.6s ease-in-out infinite;clip-path:${clipPath(SHAPES[0].edge)}}
}`;

const SIZES = {
  sm: { box: "size-4", shape: "size-4" }, // inside a button, next to its text
  md: { box: "size-10", shape: "size-7" },
  lg: { box: "size-20", shape: "size-11" }, // the page loader
};

export function MorphLoader({ size = "md", contained = false, tone = "primary", delayed = false, className }: {
  size?: keyof typeof SIZES;
  /** Put the shape on a soft round background (for the big page loader). */
  contained?: boolean;
  /** "primary" = company colour; "current" = the text colour (inside buttons). */
  tone?: "primary" | "current";
  /** Appear only after 0.15 s: a page that loads quickly then shows no flash. */
  delayed?: boolean;
  className?: string;
}) {
  const s = SIZES[size];
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center", s.box,
        contained && "rounded-full bg-primary/12", delayed && "morph-loader-appear", className)}
    >
      {/* React 19: a <style> with href + precedence is put in <head> once. */}
      <style href="morph-loader" precedence="default">{CSS}</style>
      <span className={cn("morph-loader-shape block", s.shape, tone === "primary" ? "bg-primary" : "bg-current")} />
    </span>
  );
}
