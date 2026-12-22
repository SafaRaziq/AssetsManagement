import { FractalGlass } from "@/components/brand/fractal-glass";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { publicFonts } from "@/components/landing/fonts";
import { brandStyle } from "@/lib/brand-color";

/**
 * The frame of the public pages (landing + About): fonts, colours, header and footer.
 * Behind everything: ONE fixed fractal glass on navy (like the login page, in the
 * company colour). Navy sections are see-through, so the glass shows; cream sections
 * are frosted glass sheets on top of it (glass-cream). The company colour is the
 * only accent. The design does not change with light / dark mode.
 * brandStyle() gives the company colour as CSS variables (lib/brand-color.ts).
 */
export function PublicShell({ companyName, isSetUp, brandColor, children }: {
  companyName: string;
  isSetUp: boolean;
  brandColor: string;
  children: React.ReactNode;
}) {
  return (
    <div id="top" style={brandStyle(brandColor)}
      className={`brand-scope ${publicFonts} relative isolate flex flex-1 flex-col bg-navy font-body text-cream`}>
      <FractalGlass fixed navy />
      <LandingHeader companyName={companyName} isSetUp={isSetUp} />
      <main className="flex-1">{children}</main>
      <LandingFooter companyName={companyName} isSetUp={isSetUp} />
    </div>
  );
}
