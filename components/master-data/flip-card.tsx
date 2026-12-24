"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A card with two sides that turns over in 3D when you press its flip button.
 *
 * How it works (only CSS, no animation library):
 *   1. The outer div is the 3D "camera" (perspective).
 *   2. The inner div holds BOTH sides and turns 180° around the Y axis when
 *      `flipped` is true (CSS transition = the animation).
 *   3. The back side is already turned 180°, and both sides hide their
 *      reverse ("backface-visibility: hidden"), so you only ever see one.
 *   4. Both sides sit in the same grid cell and fill it, so EVERY card has the
 *      same fixed height (give it with className, e.g. "h-72"): a long list of
 *      models scrolls inside the back instead of making the card taller.
 *
 * The front is a "picture" side: its content fills the whole card (no padding)
 * and the flip button floats in the bottom-right corner, white on the dark fade
 * the page draws there. The back is a normal padded card side.
 * The hidden side gets `inert`, so keyboard users can't tab into buttons they
 * can't see. "Reduce motion" users get an instant switch.
 */
export function FlipCard({ front, back, frontLabel, backLabel, className }: {
  front: React.ReactNode;
  back: React.ReactNode;
  /** Text of the flip button on the front, e.g. "3 models". */
  frontLabel: string;
  /** Text of the flip button on the back, e.g. "Back". */
  backLabel: string;
  /** Size of the card, e.g. "h-72". */
  className?: string;
}) {
  const [flipped, setFlipped] = useState(false);
  const face = "col-start-1 row-start-1 flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-sm [backface-visibility:hidden]";

  return (
    <div className={cn("group/flip [perspective:1200px]", className)}>
      <div
        className={cn(
          "grid h-full grid-rows-1 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] [transform-style:preserve-3d] motion-reduce:transition-none",
          flipped && "[transform:rotateY(180deg)]",
        )}
      >
        {/* Front side: the picture, with the flip button on top of it. */}
        <div className={cn(face, "relative transition-shadow duration-300 group-hover/flip:shadow-xl")} inert={flipped}>
          {front}
          <Button size="sm" variant="outline" onClick={() => setFlipped(true)}
            className="absolute right-3 bottom-3 border-white/40 bg-white/15 text-white backdrop-blur-sm hover:bg-white/30 hover:text-white dark:border-white/40 dark:bg-white/15 dark:hover:bg-white/30">
            <RotateCcw /> {frontLabel}
          </Button>
        </div>
        {/* Back side: turned 180° so it faces the right way once the card turns over. */}
        <div className={cn(face, "p-5 [transform:rotateY(180deg)]")} inert={!flipped}>
          <div className="flex min-h-0 flex-1 flex-col">{back}</div>
          <Button size="sm" variant="outline" className="mt-3 self-start" onClick={() => setFlipped(false)}>
            <RotateCcw /> {backLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
