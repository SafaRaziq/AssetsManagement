import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ChartColumn, ClipboardList, Languages, Layers, MapPinned, ShieldCheck, Wrench } from "lucide-react";
import { FractalGlass } from "@/components/brand/fractal-glass";
import { Button } from "@/components/ui/button";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { Reveal, SplitReveal } from "@/components/landing/reveal";
import { SECTIONS } from "@/lib/assets";
import { getCurrentUser } from "@/lib/auth";
import { brandStyle } from "@/lib/brand-color";
import { APP_NAME, APP_SHORT_NAME } from "@/lib/config";
import { getT } from "@/lib/i18n/server";
import { getCompanyInfo } from "@/lib/org";

/*
 * Public landing page ("/"): the company's asset portal.
 * - Logged-in users are sent straight to their dashboard.
 * - Everyone else sees the company name, what the system is for, "Log in" and "Sign up".
 * - Before the company is set up (brand-new installation) it shows "Set up".
 * All texts are English and go through t() (Malay in lib/i18n/ms.ts): the BM / EN
 * button in the top bar switches the language.
 * Animations (components/landing/reveal.tsx):
 *   <SplitReveal> = headline whose words slide up one by one when scrolled into view
 *   <Reveal>      = block that fades in and rises when scrolled into view
 * Colours: the company colour (primary) plus a few fixed accent colours, one per
 * feature card, and a dark navy band in the middle for a corporate look.
 */

// Each feature card has its own accent colour (full class names, so Tailwind finds them).
const features = [
  {
    icon: ClipboardList,
    title: "Asset register",
    text: "Every company asset with its tag, photo, serial number, purchase details and warranty.",
    accent: "bg-sky-600 text-white",
    bar: "from-sky-500 to-cyan-400",
  },
  {
    icon: MapPinned,
    title: "Assign & relocate",
    text: "See who holds each asset and where it is, with a full history of every move.",
    accent: "bg-emerald-600 text-white",
    bar: "from-emerald-500 to-teal-400",
  },
  {
    icon: Wrench,
    title: "Maintenance & disposal",
    text: "Record repairs and services, and retire assets through an approval step.",
    accent: "bg-amber-500 text-white",
    bar: "from-amber-500 to-orange-400",
  },
  {
    icon: ChartColumn,
    title: "Dashboard & reports",
    text: "Assets by status, department and category, total value and warranty alerts.",
    accent: "bg-violet-600 text-white",
    bar: "from-violet-500 to-fuchsia-400",
  },
];

// The facts in the dark band. Simple numbers that describe the system itself.
const facts = [
  { icon: Layers, value: String(SECTIONS.length), label: "asset groups" },
  { icon: ShieldCheck, value: "5", label: "user roles" },
  { icon: Languages, value: "2", label: "languages" },
];

export default async function Home() {
  if (await getCurrentUser()) redirect("/dashboard");
  const company = await getCompanyInfo();
  const companyName = company.name ?? APP_NAME;
  const t = await getT();

  return (
    // brandStyle sets the colour CSS variables; "isolate" keeps the glass layer behind the content.
    <div style={brandStyle(company.brandColor)} className="brand-scope relative isolate flex flex-1 flex-col">
      <FractalGlass fixed />
      <LandingHeader companyName={companyName} isSetUp={company.isSetUp} />

      <main className="flex-1">
        {/* ---------- Hero: text only, big and bold ----------
            The two headline lines slide up word by word; the second line has a
            moving gradient (company colour -> sky -> indigo). */}
        <section className="mx-auto flex max-w-5xl flex-col items-center px-6 pt-24 pb-24 text-center sm:pt-32 sm:pb-28">
          <Reveal>
            <p className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-4 py-1.5 text-xs font-semibold tracking-[0.2em] text-primary uppercase">
              <span className="size-1.5 rounded-full bg-primary" />
              {companyName} · {t("Asset portal")}
            </p>
          </Reveal>
          <h1 className="mt-8 text-5xl leading-[0.95] font-extrabold tracking-tighter text-balance sm:text-7xl lg:text-8xl">
            <SplitReveal text={t("Every asset.")} className="block" />
            <SplitReveal text={t("One place.")} className="block" wordClassName="text-gradient" delay={250} />
          </h1>
          <Reveal delay={500}>
            <p className="mt-8 max-w-xl text-lg text-pretty text-foreground/70 sm:text-xl">
              {t("Know where every company asset is, who has it, and what condition it is in.")}
            </p>
          </Reveal>
          <Reveal delay={700} className="mt-10 flex flex-col items-center gap-4 sm:flex-row">
            {company.isSetUp ? (
              <>
                <Button size="lg" asChild className="h-12 rounded-full bg-gradient-to-r from-primary to-indigo-600 px-8 text-base text-white shadow-lg shadow-primary/30">
                  <Link href="/login">{t("Log in")} <ArrowRight /></Link>
                </Button>
                <Link href="/about" className="text-base font-medium underline-offset-4 hover:underline">
                  {t("What is {app}?", { app: APP_SHORT_NAME })}
                </Link>
              </>
            ) : (
              <Button size="lg" asChild className="h-12 rounded-full px-8 text-base shadow-lg">
                <Link href="/signup">{t("Set up your company")} <ArrowRight /></Link>
              </Button>
            )}
          </Reveal>
        </section>

        {/* ---------- Asset sections strip: one colour per group (SECTIONS in lib/assets.ts) ---------- */}
        <section id="asset-groups" className="scroll-mt-24 px-6">
          <Reveal>
            <ul className="glass-panel mx-auto flex max-w-5xl flex-wrap justify-center gap-x-8 gap-y-4 rounded-2xl px-6 py-6">
              {SECTIONS.map((s) => (
                <li key={s.value} className="flex items-center gap-2 text-sm font-medium">
                  <span className={`flex size-8 items-center justify-center rounded-lg ${s.tile}`}>
                    <s.icon className="size-4" />
                  </span>
                  {t(s.label)}
                </li>
              ))}
            </ul>
          </Reveal>
        </section>

        {/* ---------- Features: four cards, each with its own accent colour ---------- */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24">
          <div className="mx-auto max-w-2xl text-center">
            <SplitReveal as="h2" text={t("Everything about your assets, from purchase to disposal")}
              className="text-3xl font-bold tracking-tight text-balance sm:text-4xl" />
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f, i) => (
              <Reveal key={f.title} delay={i * 120}>
                <div className="glass-panel group relative h-full overflow-hidden rounded-2xl p-6 transition-transform duration-300 hover:-translate-y-1">
                  {/* coloured line along the top of the card */}
                  <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${f.bar}`} />
                  <span className={`mb-4 flex size-11 items-center justify-center rounded-xl shadow-md ${f.accent}`}>
                    <f.icon className="size-5" />
                  </span>
                  <h3 className="font-semibold">{t(f.title)}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{t(f.text)}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ---------- Dark corporate band with a few facts ---------- */}
        <section className="relative overflow-hidden bg-slate-950 px-6 py-24 text-white">
          {/* soft glows in the company colour and indigo */}
          <div aria-hidden className="absolute -top-32 -left-32 size-96 rounded-full bg-primary/40 blur-3xl" />
          <div aria-hidden className="absolute -right-24 -bottom-40 size-96 rounded-full bg-indigo-600/40 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
            <div>
              <SplitReveal as="h2" text={t("Built for the whole team")}
                className="text-3xl font-bold tracking-tight sm:text-5xl" />
              <Reveal delay={300}>
                <p className="mt-6 max-w-lg text-lg text-white/70">
                  {t("Administrators, ICT Officers, staff, management and auditors each see exactly what they need, in English or Bahasa Melayu.")}
                </p>
                <Link href="/about" className="mt-8 inline-flex items-center gap-2 font-semibold text-sky-300 hover:text-sky-200">
                  {t("Learn more about {app}", { app: APP_SHORT_NAME })} <ArrowRight className="size-4" />
                </Link>
              </Reveal>
            </div>
            <div className="grid grid-cols-3 gap-4">
              {facts.map((f, i) => (
                <Reveal key={f.label} delay={i * 150}>
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center backdrop-blur">
                    <f.icon className="mx-auto size-6 text-sky-300" />
                    <p className="mt-3 text-4xl font-extrabold">{f.value}</p>
                    <p className="mt-1 text-sm text-white/60">{t(f.label)}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Call to action band with a gradient ---------- */}
        <section className="px-6 py-24">
          <Reveal>
            <div className="mx-auto max-w-5xl rounded-3xl bg-gradient-to-br from-primary via-sky-600 to-indigo-700 px-8 py-14 text-center text-white shadow-xl shadow-primary/20">
              <SplitReveal as="h2" text={t("Ready to find any asset in seconds?")}
                className="text-3xl font-bold tracking-tight text-balance sm:text-4xl" />
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button size="lg" asChild className="h-12 rounded-full bg-white px-8 text-base text-slate-900 hover:bg-white/90">
                  <Link href="/login">{t("Log in")} <ArrowRight /></Link>
                </Button>
                {company.isSetUp && (
                  <Link href="/signup" className="font-medium text-white/90 underline-offset-4 hover:underline">
                    {t("New here? Create an account")}
                  </Link>
                )}
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <LandingFooter companyName={companyName} isSetUp={company.isSetUp} />
    </div>
  );
}
