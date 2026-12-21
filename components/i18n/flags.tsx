import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Two small flags for the language button, drawn as SVG.
 * (Flag emoji are not used: Windows shows them as the letters "MY" / "GB".)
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

/** United Kingdom (Union Jack), the usual flag for "English". */
export function UkFlag({ className }: { className?: string }) {
  const clip = useId(); // unique id: the page can show more than one button
  return (
    <svg viewBox="0 0 60 30" className={cn("h-3.5 w-7 rounded-[2px] ring-1 ring-black/10", className)} aria-hidden>
      <clipPath id={clip}>
        <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
      </clipPath>
      <rect width="60" height="30" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${clip})`} stroke="#c8102e" strokeWidth="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#c8102e" strokeWidth="6" />
    </svg>
  );
}
