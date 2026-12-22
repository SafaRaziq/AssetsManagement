import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ChartColumn, ClipboardList, MapPinned, Wrench } from "lucide-react";
import { FractalGlass } from "@/components/brand/fractal-glass";
import { Button } from "@/components/ui/button";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { SECTIONS } from "@/lib/assets";
import { getCurrentUser } from "@/lib/auth";
import { brandStyle } from "@/lib/brand-color";
import { APP_NAME } from "@/lib/config";
import { getCompanyInfo } from "@/lib/org";

/*
 * Public landing page ("/"): the company's asset portal.
 * - Logged-in users are sent straight to their dashboard.
 * - Everyone else sees the company name, what the system is for, "Log in" and "Sign up".
 * - Before the company is set up (brand-new installation) it shows "Set up".
 * The background is the fractal glass design in the company colour, which an
 * Administrator picks in Company settings (see lib/brand-color.ts).
 * All texts are in the arrays below, so they are easy to edit.
 */

const features = [
  {
    icon: ClipboardList,
    title: "Asset register",
    text: "Every company asset with its tag, photo, serial number, purchase details and warranty.",
  },
  {
    icon: MapPinned,
    title: "Assign & relocate",
    text: "See who holds each asset and where it is, with a full history of every move.",
  },
  {
    icon: Wrench,
    title: "Maintenance & disposal",
    text: "Record repairs and services, and retire assets through an approval step.",
  },
  {
    icon: ChartColumn,
    title: "Dashboard & reports",
    text: "Assets by status, department and category, total value and warranty alerts.",
  },
];

export default async function Home() {
  if (await getCurrentUser()) redirect("/dashboard");
  const company = await getCompanyInfo();
  const companyName = company.name ?? APP_NAME;

  return (
    // brandStyle sets the colour CSS variables; "isolate" keeps the glass layer behind the content.
    <div style={brandStyle(company.brandColor)} className="brand-scope relative isolate flex flex-1 flex-col">
      <FractalGlass fixed />
      <LandingHeader companyName={companyName} isSetUp={company.isSetUp} />

      <main className="flex-1">
        {/* ---------- Hero: text only, big and bold ----------
            One short headline in two lines (the second in the company colour),
            one sentence, two buttons. No pictures: the type does the work. */}
        <section className="mx-auto flex max-w-5xl flex-col items-center px-6 pt-24 pb-24 text-center sm:pt-32 sm:pb-28">
          <p className="text-xs font-semibold tracking-[0.25em] text-foreground/60 uppercase">
            {companyName} · Asset portal
          </p>
          <h1 className="mt-8 text-5xl leading-[0.95] font-extrabold tracking-tighter text-balance sm:text-7xl lg:text-8xl">
            Every asset.
            <span className="block text-primary">One place.</span>
          </h1>
          <p className="mt-8 max-w-xl text-lg text-pretty text-foreground/70 sm:text-xl">
            Know where every company asset is, who has it, and what condition it is in.
          </p>
          <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row">
            {company.isSetUp ? (
              <>
                <Button size="lg" asChild className="h-12 rounded-full px-8 text-base shadow-lg">
                  <Link href="/login">Log in <ArrowRight /></Link>
                </Button>
                <Link href="/signup" className="text-base font-medium underline-offset-4 hover:underline">
                  New here? Create an account
                </Link>
              </>
            ) : (
              <Button size="lg" asChild className="h-12 rounded-full px-8 text-base shadow-lg">
                <Link href="/signup">Set up your company <ArrowRight /></Link>
              </Button>
            )}
          </div>
        </section>

        {/* ---------- Asset sections strip ---------- */}
        <section id="asset-groups" className="scroll-mt-24 px-6">
          <ul className="glass-panel mx-auto flex max-w-5xl flex-wrap justify-center gap-x-10 gap-y-4 rounded-2xl px-6 py-6">
            {/* The asset sections, from SECTIONS in lib/assets.ts. */}
            {SECTIONS.map((s) => (
              <li key={s.value} className="flex items-center gap-2 text-sm font-medium">
                <s.icon className="size-5 text-primary" /> {s.label}
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- Features ---------- */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-6 py-20">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <div key={f.title} className="glass-panel rounded-2xl p-6 transition-transform duration-300 hover:-translate-y-1">
                <span className="mb-4 flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <f.icon className="size-5" />
                </span>
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <LandingFooter companyName={companyName} isSetUp={company.isSetUp} />
    </div>
  );
}
