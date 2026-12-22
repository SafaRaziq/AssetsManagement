import { FractalGlass } from "@/components/brand/fractal-glass";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { publicFonts } from "@/components/landing/fonts";
import { brandStyle } from "@/lib/brand-color";

/**
 * The frame of the public pages (landing + About): fonts, colours, header and footer.
 * Behind everything: ONE fixed fractal glass, the same as on the login page
 * (pale in light mode, navy in dark mode). Normal sections are see-through, so the
 * glass shows; light sections are frosted glass sheets on top of it (CreamSheet).
 * The company colour is the only accent. Text colour "ink" = navy in light mode,
 * cream in dark mode (app/globals.css), so light / dark mode switch by themselves.
 * brandStyle() gives the company colour as CSS variables (lib/brand-color.ts).
 */
export function PublicShell({ companyName, isSetUp, brandColor, children }: {
  companyName: string;
  isSetUp: boolean;
  brandColor: string;
  children: React.ReactNode;
}) {
  return (
    <div style={brandStyle(brandColor)}
      className={`brand-scope ${publicFonts} relative isolate flex flex-1 flex-col bg-background font-body text-ink`}>
      {/* still: no drifting lights, so long pages scroll smoothly on slower laptops */}
      <FractalGlass fixed still />
      <LandingHeader companyName={companyName} isSetUp={isSetUp} />
      <main className="flex-1">{children}</main>
      <LandingFooter companyName={companyName} isSetUp={isSetUp} />
    </div>
  );
}
