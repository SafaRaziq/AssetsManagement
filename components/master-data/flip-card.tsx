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
 *   4. Both sides sit in the same grid cell, so the card is as tall as the
 *      taller side and nothing jumps when it turns.
 * The hidden side gets `inert`, so keyboard users can't tab into buttons they
 * can't see. "Reduce motion" users get an instant switch.
 */
export function FlipCard({ front, back, frontLabel, backLabel, className }: {
  front: React.ReactNode;
  back: React.ReactNode;
  /** Text of the flip button on the front, e.g. "Show 3 models". */
  frontLabel: string;
  /** Text of the flip button on the back, e.g. "Back". */
  backLabel: string;
  className?: string;
}) {
  const [flipped, setFlipped] = useState(false);
  const face = "col-start-1 row-start-1 flex flex-col rounded-xl border bg-card p-5 text-card-foreground shadow-sm [backface-visibility:hidden]";

  return (
    <div className={cn("[perspective:1200px]", className)}>
      <div
        className={cn(
          "grid h-full transition-transform duration-500 ease-out [transform-style:preserve-3d] motion-reduce:transition-none",
          flipped && "[transform:rotateY(180deg)]",
        )}
      >
        {/* Front side */}
        <div className={face} inert={flipped}>
          <div className="flex-1">{front}</div>
          <Button size="sm" variant="outline" className="mt-4 self-start" onClick={() => setFlipped(true)}>
            <RotateCcw /> {frontLabel}
          </Button>
        </div>
        {/* Back side: turned 180° so it faces the right way once the card turns over. */}
        <div className={cn(face, "[transform:rotateY(180deg)]")} inert={!flipped}>
          <div className="flex-1">{back}</div>
          <Button size="sm" variant="outline" className="mt-4 self-start" onClick={() => setFlipped(false)}>
            <RotateCcw /> {backLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
