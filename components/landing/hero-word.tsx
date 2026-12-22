/**
 * The huge word at the top of the landing page (the product name) with an arch
 * in the company colour behind its first letters.
 * Outside the arch the letters have the page text colour; inside it they have the
 * text colour for ON the company colour. How: the word is drawn TWICE in the same
 * place. The arch (overflow hidden) holds the second copy, moved back by exactly the arch's own offset, so both copies line up.
 * All sizes are in "em" (= the font size), so this works on every screen size.
 * Animations (app/globals.css): .hero-letter rises letter by letter, .hero-arch
 * grows up from the bottom.
 */
// left / top / width of the arch, and how far it reaches below the bottom of the
// line box (the letters stand a little lower than the box, so the arch goes down
// to their foot). All in em.
const ARCH = { left: -0.12, top: -0.34, width: 1.45, below: 0.026 };

function Letters({ word }: { word: string }) {
  return [...word].map((letter, i) => (
    <span key={i} className="hero-letter" style={{ "--i": i } as React.CSSProperties}>{letter}</span>
  ));
}

export function HeroWord({ word }: { word: string }) {
  return (
    <h1 aria-label={word}
      className="font-display text-[clamp(6.5rem,34vw,26rem)] leading-[0.8] tracking-tight whitespace-nowrap uppercase">
      <span aria-hidden className="relative inline-block">
        <span className="relative text-ink"><Letters word={word} /></span>
        {/* the arch: from ARCH.top down to the foot of the letters */}
        <span className="hero-arch absolute overflow-hidden rounded-t-full bg-primary"
          style={{ left: `${ARCH.left}em`, top: `${ARCH.top}em`, width: `${ARCH.width}em`, bottom: `${-ARCH.below}em` }}>
          <span className="absolute text-primary-foreground" style={{ left: `${-ARCH.left}em`, top: `${-ARCH.top}em` }}>
            <Letters word={word} />
          </span>
        </span>
      </span>
    </h1>
  );
}
