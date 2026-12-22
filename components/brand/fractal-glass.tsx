/**
 * The "fractal glass" background: coloured lights seen through reeded glass.
 * Pure CSS (see the "Fractal glass" block in app/globals.css), no images, no JavaScript.
 *
 * It takes its colour from the CSS variable --glass, which a parent element sets
 * with brandStyle(color) from lib/brand-color.ts. That parent also needs
 * "relative isolate", so this layer (z-index -10) sits behind its content.
 *
 * fixed: stay in place while the page scrolls instead of covering only the parent box.
 * quiet: faint and still, for behind the pages INSIDE the app.
 * navy:  always on a deep navy base, in light AND dark mode (public landing + About pages).
 */
export function FractalGlass({ fixed = false, quiet = false, navy = false }: {
  fixed?: boolean;
  quiet?: boolean;
  navy?: boolean;
}) {
  const className = ["fractal-glass", quiet && "fractal-glass--quiet", navy && "fractal-glass--navy"].filter(Boolean).join(" ");
  return (
    <div aria-hidden className={className} style={fixed ? { position: "fixed" } : undefined}>
      <div className="fractal-glass__light" />
      <div className="fractal-glass__refract" />
      <div className="fractal-glass__flutes" />
      <div className="fractal-glass__grain" />
    </div>
  );
}
