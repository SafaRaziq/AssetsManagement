import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ChartColumn, ClipboardList, MapPinned, Wrench } from "lucide-react";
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
 * Design: calm and corporate. Text is black / grey; the company colour (primary)
 * is used only for buttons and small icon squares. The background glass is "quiet".
 * All texts go through t() (Malay in lib/i18n/ms.ts): the BM / EN button switches.
 * Animations (components/landing/reveal.tsx):
 *   <SplitReveal> = headline whose words slide up one by one when scrolled into view
 *   <Reveal>      = block that fades in and rises when scrolled into view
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

// Simple facts about the system itself, shown in one row.
const facts = [
  { value: String(SECTIONS.length), label: "asset groups" },
  { value: "5", label: "user roles" },
  { value: "2", label: "languages" },
];

export default async function Home() {
  if (await getCurrentUser()) redirect("/dashboard");
  const company = await getCompanyInfo();
  const companyName = company.name ?? APP_NAME;
  const t = await getT();

  return (
    // brandStyle sets the colour CSS variables; "isolate" keeps the glass layer behind the content.
    <div style={brandStyle(company.brandColor)} className="brand-scope relative isolate flex flex-1 flex-col">
      <FractalGlass fixed quiet />
      <LandingHeader companyName={companyName} isSetUp={company.isSetUp} />

      <main className="flex-1">
        {/* ---------- Hero: text only ----------
            The two headline lines slide up word by word; the second line is grey. */}
        <section className="mx-auto flex max-w-4xl flex-col items-center px-6 pt-24 pb-20 text-center sm:pt-32">
          <Reveal>
            <p className="text-xs font-semibold tracking-[0.25em] text-muted-foreground uppercase">
              {companyName} · {t("Asset portal")}
            </p>
          </Reveal>
          <h1 className="mt-8 text-5xl leading-[1] font-bold tracking-tight text-balance sm:text-7xl">
            <SplitReveal text={t("Every asset.")} className="block" />
            <SplitReveal text={t("One place.")} className="block text-muted-foreground" delay={250} />
          </h1>
          <Reveal delay={500}>
            <p className="mx-auto mt-8 max-w-xl text-lg text-pretty text-muted-foreground">
              {t("Know where every company asset is, who has it, and what condition it is in.")}
            </p>
          </Reveal>
          <Reveal delay={650} className="mt-10 flex flex-col items-center gap-3 sm:flex-row">
            {company.isSetUp ? (
              <>
                <Button size="lg" asChild className="h-11 rounded-full px-7">
                  <Link href="/login">{t("Log in")} <ArrowRight /></Link>
                </Button>
                <Button size="lg" variant="outline" asChild className="h-11 rounded-full px-7">
                  <Link href="/about">{t("What is {app}?", { app: APP_SHORT_NAME })}</Link>
                </Button>
              </>
            ) : (
              <Button size="lg" asChild className="h-11 rounded-full px-7">
                <Link href="/signup">{t("Set up your company")} <ArrowRight /></Link>
              </Button>
            )}
          </Reveal>
        </section>

        {/* ---------- Asset groups (SECTIONS in lib/assets.ts) ---------- */}
        <section id="asset-groups" className="scroll-mt-24 px-6">
          <Reveal>
            <ul className="glass-panel mx-auto flex max-w-4xl flex-wrap justify-center gap-x-8 gap-y-3 rounded-2xl px-6 py-5 text-sm font-medium text-muted-foreground">
              {SECTIONS.map((s) => (
                <li key={s.value} className="flex items-center gap-2">
                  <s.icon className="size-4" /> {t(s.label)}
                </li>
              ))}
            </ul>
          </Reveal>
        </section>

        {/* ---------- Features ---------- */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold tracking-[0.25em] text-muted-foreground uppercase">{t("Features")}</p>
            <SplitReveal as="h2" text={t("Everything about your assets, from purchase to disposal")}
              className="mt-4 text-3xl font-bold tracking-tight text-balance sm:text-4xl" />
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f, i) => (
              <Reveal key={f.title} delay={i * 100}>
                <div className="glass-panel h-full rounded-2xl p-6">
                  <span className="mb-4 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <f.icon className="size-5" />
                  </span>
                  <h3 className="font-semibold">{t(f.title)}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t(f.text)}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ---------- Built for the whole team + facts ---------- */}
        <section className="mx-auto max-w-6xl px-6 pb-24">
          <Reveal>
            <div className="glass-panel grid items-center gap-10 rounded-3xl p-8 sm:p-12 lg:grid-cols-2">
              <div>
                <SplitReveal as="h2" text={t("Built for the whole team")} className="text-3xl font-bold tracking-tight" />
                <p className="mt-4 text-muted-foreground">
                  {t("Administrators, ICT Officers, staff, management and auditors each see exactly what they need, in English or Bahasa Melayu.")}
                </p>
                <Link href="/about" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline">
                  {t("Learn more about {app}", { app: APP_SHORT_NAME })} <ArrowRight className="size-4" />
                </Link>
              </div>
              {/* three numbers side by side, separated by thin lines */}
              <dl className="grid grid-cols-3 divide-x divide-foreground/10 text-center">
                {facts.map((f) => (
                  <div key={f.label} className="px-2">
                    <dt className="sr-only">{t(f.label)}</dt>
                    <dd className="text-4xl font-bold tracking-tight">{f.value}</dd>
                    <dd className="mt-1 text-sm text-muted-foreground">{t(f.label)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </Reveal>
        </section>

        {/* ---------- Call to action ---------- */}
        <section className="px-6 pb-28 text-center">
          <SplitReveal as="h2" text={t("Ready to find any asset in seconds?")}
            className="text-3xl font-bold tracking-tight text-balance sm:text-4xl" />
          <Reveal delay={300} className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" asChild className="h-11 rounded-full px-7">
              <Link href="/login">{t("Log in")} <ArrowRight /></Link>
            </Button>
            {company.isSetUp && (
              <Link href="/signup" className="text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                {t("New here? Create an account")}
              </Link>
            )}
          </Reveal>
        </section>
      </main>

      <LandingFooter companyName={companyName} isSetUp={company.isSetUp} />
    </div>
  );
}
