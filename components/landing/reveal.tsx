"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Scroll animations for the landing and About pages (CSS in app/globals.css).
 *
 * useInView: tells when an element has scrolled into the screen (once).
 * It uses the browser's IntersectionObserver: no scroll listeners needed.
 */
function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect(); // animate only the first time
      }
    }, { threshold: 0.2 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, visible] as const;
}

/**
 * Split reveal: the text is cut into words, and every word slides up from
 * behind an invisible edge, one after the other, when the text scrolls into view.
 *   <SplitReveal as="h2" text="Built for the whole team" />
 * delay (ms) starts it later, e.g. for the second line of a headline.
 * wordClassName styles every word (e.g. "text-gradient": a gradient must sit on
 * the moving word itself, the browser does not paint it through moved children).
 * Screen readers read the whole sentence once (aria-label), not word by word.
 */
export function SplitReveal({ text, as: Tag = "span", className, wordClassName, delay = 0 }: {
  text: string;
  wordClassName?: string;
  as?: "h1" | "h2" | "h3" | "p" | "span";
  className?: string;
  delay?: number;
}) {
  const [ref, visible] = useInView<HTMLElement>();
  const words = text.split(" ");
  return (
    <Tag ref={ref as React.Ref<never>} aria-label={text}
      className={cn("split-reveal", visible && "is-visible", className)}
      style={{ "--d": `${delay}ms` } as React.CSSProperties}>
      {words.map((word, i) => (
        // The space goes BETWEEN the word boxes (inside them it would be dropped).
        <Fragment key={i}>
          <span aria-hidden className="split-word">
            <span className={wordClassName} style={{ "--i": i } as React.CSSProperties}>{word}</span>
          </span>
          {i < words.length - 1 && " "}
        </Fragment>
      ))}
    </Tag>
  );
}

/** Reveal: a block that fades in and rises when it scrolls into view. */
export function Reveal({ children, className, delay = 0 }: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const [ref, visible] = useInView<HTMLDivElement>();
  return (
    <div ref={ref} className={cn("reveal", visible && "is-visible", className)}
      style={{ "--d": `${delay}ms` } as React.CSSProperties}>
      {children}
    </div>
  );
}
