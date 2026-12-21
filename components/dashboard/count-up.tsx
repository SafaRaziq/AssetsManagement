"use client";

import { useEffect, useRef, useState } from "react";
import { formatMoney, formatNumber } from "@/lib/format";

/**
 * A number that counts up from 0 to its real value when the page opens
 * (about one second, fast at first and slowing down at the end). When a filter
 * changes the value, it glides from the old number to the new one, so you can
 * see at a glance how much the filter changed.
 * currency given -> shown as money ("RM 1,234.00"), else as a plain number.
 * People who ask their computer for less motion see the final number at once.
 */
export function CountUp({ value, currency, duration = 1000 }: { value: number; currency?: string; duration?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0); // where the next animation starts (the number on screen now)

  useEffect(() => {
    // Less motion wanted: a duration of 0 jumps to the final number in the first frame.
    const ms = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : duration;
    let frame = 0;
    const start = performance.now();
    const startValue = from.current;
    const tick = (now: number) => {
      const t = ms ? Math.min(1, (now - start) / ms) : 1;
      const eased = 1 - Math.pow(1 - t, 3); // "ease out": slows down near the end
      const current = startValue + (value - startValue) * eased;
      from.current = current;
      setShown(t < 1 ? current : value);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame); // stop if the value changes mid-way
  }, [value, duration]);

  // Money keeps its cents only at the very end, so the digits don't flicker.
  const text = currency
    ? formatMoney(shown === value ? value : Math.round(shown), currency)
    : formatNumber(Math.round(shown));
  // tabular-nums: every digit has the same width, so the number doesn't jiggle while counting.
  return <span className="tabular-nums">{text}</span>;
}
