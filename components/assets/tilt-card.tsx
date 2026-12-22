"use client";

import Link from "next/link";
import { useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * A link shaped like a card that tilts in 3D towards the mouse pointer.
 *
 * How it works (no animation library needed):
 *   1. On every mouse move we work out where the pointer is on the card,
 *      from 0 (left/top) to 1 (right/bottom).
 *   2. We turn that into two angles and store them in CSS variables
 *      (--rx, --ry). The card's CSS "transform" reads those variables:
 *      rotateX(--rx) rotateY(--ry), seen through the outer div's
 *      "perspective" (the 3D camera)  -> the 3D tilt.
 *   3. A soft white light (the "glare") follows the pointer (--gx, --gy).
 *   4. When the mouse leaves, the variables go back to 0 and the card
 *      smoothly flattens again (CSS transition).
 * Children with a translateZ(...) transform float above the card, which makes
 * the depth visible. (No overflow-hidden here: it would flatten those layers.)
 * Touch screens and users who turned on "reduce motion" in their system
 * settings get a normal, flat card.
 */
const MAX_ANGLE = 12; // degrees

export function TiltCard({ href, className, children, label }: {
  href: string;
  className?: string;
  children: React.ReactNode;
  /** Text for screen readers, e.g. "Open IT assets". */
  label: string;
}) {
  const ref = useRef<HTMLAnchorElement>(null);

  function handleMove(e: React.PointerEvent<HTMLAnchorElement>) {
    const card = ref.current;
    if (!card || e.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const box = card.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width; // 0 = left edge, 1 = right edge
    const y = (e.clientY - box.top) / box.height; // 0 = top edge, 1 = bottom edge
    card.style.setProperty("--ry", `${(x - 0.5) * 2 * MAX_ANGLE}deg`); // left/right tilt
    card.style.setProperty("--rx", `${(0.5 - y) * 2 * MAX_ANGLE}deg`); // up/down tilt
    card.style.setProperty("--gx", `${x * 100}%`);
    card.style.setProperty("--gy", `${y * 100}%`);
    card.style.setProperty("--glare", "1");
  }

  function handleLeave() {
    const card = ref.current;
    if (!card) return;
    card.style.setProperty("--rx", "0deg");
    card.style.setProperty("--ry", "0deg");
    card.style.setProperty("--glare", "0");
  }

  return (
    // The outer div gives the 3D "camera" (perspective); the link is the card that turns.
    <div className="h-full [perspective:1000px]">
      <Link
        ref={ref}
        href={href}
        aria-label={label}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        className={cn(
          "group relative block h-full rounded-xl border bg-card p-6 text-card-foreground shadow-sm",
          "transition-[transform,box-shadow] duration-200 ease-out [transform-style:preserve-3d]",
          "[transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))]",
          "hover:shadow-xl focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
          "motion-reduce:transition-none",
          className,
        )}
      >
        {children}
        {/* The glare: a soft light at the pointer position, only while hovering. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-200 [opacity:var(--glare,0)]
            [background:radial-gradient(circle_at_var(--gx,50%)_var(--gy,50%),rgb(255_255_255/0.28),transparent_55%)]
            dark:[background:radial-gradient(circle_at_var(--gx,50%)_var(--gy,50%),rgb(255_255_255/0.10),transparent_55%)]"
        />
      </Link>
    </div>
  );
}
