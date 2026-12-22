import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Reveal } from "@/components/landing/reveal";
import { cn } from "@/lib/utils";

/*
 * Small building blocks of the public pages (landing + About), navy + cream design.
 * Colours: navy / cream (app/globals.css) and the company colour
 * (text-brand-dark on navy, text-brand-light on cream).
 * Fonts: font-display (huge headlines), font-label (small typewriter labels).
 */

/** An 8-pointed star, used as a divider in labels and ribbons. */
export function Burst({ className }: { className?: string }) {
  // 16 corners: long and short arms one after the other
  const points = Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 === 0 ? 12 : 4.5;
    const a = (Math.PI * i) / 8;
    return `${(12 + r * Math.sin(a)).toFixed(2)},${(12 - r * Math.cos(a)).toFixed(2)}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 24 24" className={cn("inline-block size-3 shrink-0", className)} aria-hidden>
      <polygon points={points} fill="currentColor" />
    </svg>
  );
}

/** Small label above a heading: star + typewriter capitals, e.g. "✷ FEATURES". */
export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("flex items-center gap-2 font-label text-xs font-bold tracking-[0.2em] uppercase", className)}>
      <Burst className="text-brand-dark" />
      {children}
    </p>
  );
}

/**
 * Rounded button-link with typewriter capitals and an arrow.
 *   tone "brand" = company colour (for navy sections), "navy" = for cream sections,
 *   "ghost" = outline only, on navy.
 */
export function PillLink({ href, children, tone = "brand", className }: {
  href: string;
  children: React.ReactNode;
  tone?: "brand" | "navy" | "ghost";
  className?: string;
}) {
  return (
    <Link href={href} className={cn(
      "inline-flex h-12 items-center gap-2 rounded-full px-7 font-label text-xs font-bold tracking-[0.15em] uppercase transition-transform hover:-translate-y-0.5",
      tone === "brand" && "bg-brand-dark text-navy",
      tone === "navy" && "bg-navy text-cream",
      tone === "ghost" && "border border-cream/30 text-cream hover:bg-cream/10",
      className,
    )}>
      {children}
      <ArrowUpRight className="size-4" />
    </Link>
  );
}

/**
 * A tilted ribbon whose words scroll sideways forever (CSS .ribbon-track).
 * The words are there twice, so the loop has no gap. Every second word is an outline.
 * tone "brand" = company colour band, "cream" = cream band. Both have navy letters.
 */
export function Ribbon({ words, tone, tilt, reverse = false }: {
  words: string[];
  tone: "brand" | "cream";
  tilt: number;
  reverse?: boolean;
}) {
  const row = (copy: number) => words.map((w, i) => (
    <span key={`${copy}-${i}`} className="flex items-center gap-8 pr-8" aria-hidden={copy === 1 || undefined}>
      <span className={cn(i % 2 === 1 && "text-outline")}>{w}</span>
      <Burst className="size-7 sm:size-9" />
    </span>
  ));
  return (
    <div style={{ rotate: `${tilt}deg` }}
      className={cn("relative -left-[10%] w-[120%] py-3 text-navy shadow-2xl sm:py-4", tone === "brand" ? "bg-brand-dark" : "bg-cream")}>
      <div className="ribbon-track font-display text-5xl uppercase sm:text-7xl" data-reverse={reverse || undefined}>
        {row(0)}
        {row(1)}
      </div>
    </div>
  );
}

/**
 * Numbered list: 01, 02, 03 ... with a big title, a sentence and a small tag on the right.
 * Each row fades in when it scrolls into view. Made for the cream sheets.
 */
export function NumberedList({ items }: { items: { title: string; text: string; tag: string }[] }) {
  return (
    <ol className="border-t border-navy/15">
      {items.map((item, i) => (
        <li key={item.title} className="border-b border-navy/15">
          <Reveal delay={i * 80} className="grid gap-3 py-8 sm:grid-cols-[4rem_1fr_auto] sm:items-start sm:gap-6">
            <span className="font-label text-sm font-bold text-navy/50 sm:pt-3">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <h3 className="font-display text-4xl leading-none uppercase sm:text-5xl">{item.title}</h3>
              <p className="mt-3 max-w-xl text-base text-navy/70">{item.text}</p>
            </div>
            <span className="w-fit rounded-full border border-navy/25 px-4 py-1.5 font-label text-[11px] font-bold tracking-[0.15em] uppercase">
              {item.tag}
            </span>
          </Reveal>
        </li>
      ))}
    </ol>
  );
}

/**
 * A light section: a big frosted cream glass sheet (glass-cream) that floats on
 * the navy fractal glass, with a little navy glass visible around its edges.
 */
export function CreamSheet({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 px-3 sm:px-5">
      <div className="glass-cream mx-auto max-w-[90rem] rounded-[2rem] text-navy sm:rounded-[3rem]">{children}</div>
    </section>
  );
}
