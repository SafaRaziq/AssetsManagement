import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Eye, FileSearch, PackagePlus, RotateCcw, ShieldCheck, UserRound, UserRoundCheck, Wrench } from "lucide-react";
import { FractalGlass } from "@/components/brand/fractal-glass";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { Reveal, SplitReveal } from "@/components/landing/reveal";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { brandStyle } from "@/lib/brand-color";
import { APP_NAME, APP_SHORT_NAME } from "@/lib/config";
import { getT } from "@/lib/i18n/server";
import { getCompanyInfo } from "@/lib/org";
import { ROLE_LABELS } from "@/lib/permissions";

/*
 * Public About page ("/about"): explains what the system is, with one asset
 * photo (public/about/laptop.jpg, a static file: anyone may see it, unlike the
 * private photos in Supabase Storage), the life of an asset in 4 steps and the 5 roles.
 * Logged-in users may open it too (then the button goes to the dashboard).
 * It is listed in PUBLIC_PATHS in lib/supabase/proxy.ts, so no login is needed.
 * Animations: see components/landing/reveal.tsx. Texts: t() + lib/i18n/ms.ts.
 */

export const metadata = { title: "About" };

// The life of an asset, in 4 steps. Each step has its own colour.
const steps = [
  { icon: PackagePlus, title: "Register", text: "Add the asset with its tag, photo, serial number and purchase details. Print a QR label.", color: "bg-sky-600" },
  { icon: UserRoundCheck, title: "Assign", text: "Give it to an employee and a room. Every move is kept in the history.", color: "bg-emerald-600" },
  { icon: Wrench, title: "Maintain", text: "Record repairs and services with costs, vendors and before / after photos.", color: "bg-amber-500" },
  { icon: RotateCcw, title: "Return or retire", text: "Staff return assets to HQ; old assets are disposed of after approval.", color: "bg-violet-600" },
];

// The 5 roles with a one-line summary (the full descriptions are in lib/permissions.ts).
const roles = [
  { icon: ShieldCheck, role: "admin", text: "Runs the system: users, roles, settings and approvals." },
  { icon: BadgeCheck, role: "asset_manager", text: "Registers, assigns and repairs assets every day." },
  { icon: UserRound, role: "staff", text: "Sees and requests equipment, and returns it." },
  { icon: Eye, role: "viewer", text: "Follows the dashboard and reports." },
  { icon: FileSearch, role: "auditor", text: "Checks records and history for audits." },
] as const;

export default async function AboutPage() {
  const [company, user, t] = await Promise.all([getCompanyInfo(), getCurrentUser(), getT()]);
  const companyName = company.name ?? APP_NAME;

  return (
    <div style={brandStyle(company.brandColor)} className="brand-scope relative isolate flex flex-1 flex-col">
      <FractalGlass fixed />
      <LandingHeader companyName={companyName} isSetUp={company.isSetUp} />

      <main className="flex-1">
        {/* ---------- Intro: text on the left, the floating asset photo on the right ---------- */}
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-6 pt-20 pb-24 lg:grid-cols-2">
          <div>
            <Reveal>
              <p className="text-xs font-semibold tracking-[0.25em] text-primary uppercase">{t("About")}</p>
            </Reveal>
            <h1 className="mt-6 text-4xl leading-tight font-extrabold tracking-tight sm:text-6xl">
              <SplitReveal text={t("What is {app}?", { app: APP_SHORT_NAME })} wordClassName="text-gradient" />
            </h1>
            <Reveal delay={300}>
              <p className="mt-6 text-lg text-foreground/75">
                {t("{app} keeps every asset of {company} in one place: laptops, vehicles, machinery, furniture and office equipment.", { app: APP_NAME, company: companyName })}
              </p>
              <p className="mt-4 text-lg text-foreground/75">
                {t("Everyone can see what the company owns, who is using it, where it is and when it needs a service, instead of searching through spreadsheets.")}
              </p>
            </Reveal>
          </div>

          <Reveal delay={200} className="relative">
            {/* coloured glow behind the photo */}
            <div aria-hidden className="absolute inset-6 -z-10 rounded-full bg-gradient-to-tr from-primary/50 via-sky-400/40 to-indigo-500/40 blur-3xl" />
            <div className="float-slow rounded-3xl bg-white p-6 shadow-2xl ring-1 ring-black/5">
              <Image src="/about/laptop.jpg" alt={t("A company laptop registered in {app}", { app: APP_SHORT_NAME })}
                width={1203} height={632} priority className="h-auto w-full" />
              {/* a small "asset tag" under the photo, as it looks in the system */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-slate-900">
                <div>
                  <p className="font-mono text-xs text-slate-500">AST-00004</p>
                  <p className="font-semibold">Dell Latitude 5440</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
                  {t("In use")}
                </span>
              </div>
            </div>
          </Reveal>
        </section>

        {/* ---------- How it works: the life of an asset ---------- */}
        <section className="mx-auto max-w-6xl px-6 pb-24">
          <SplitReveal as="h2" text={t("The life of an asset")} className="text-center text-3xl font-bold tracking-tight sm:text-4xl" />
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => (
              <Reveal key={s.title} delay={i * 150}>
                <div className="glass-panel h-full rounded-2xl p-6">
                  <div className="flex items-center gap-3">
                    <span className={`flex size-11 items-center justify-center rounded-xl text-white shadow-md ${s.color}`}>
                      <s.icon className="size-5" />
                    </span>
                    <span className="text-sm font-semibold text-muted-foreground">{t("Step {n}", { n: i + 1 })}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold">{t(s.title)}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{t(s.text)}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ---------- The 5 roles, on a dark band ---------- */}
        <section className="relative overflow-hidden bg-slate-950 px-6 py-24 text-white">
          <div aria-hidden className="absolute -top-40 right-0 size-96 rounded-full bg-primary/40 blur-3xl" />
          <div className="relative mx-auto max-w-6xl">
            <SplitReveal as="h2" text={t("One system, five roles")} className="text-3xl font-bold tracking-tight sm:text-5xl" />
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {roles.map((r, i) => (
                <Reveal key={r.role} delay={i * 100}>
                  <div className="h-full rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
                    <r.icon className="size-6 text-sky-300" />
                    <p className="mt-3 font-semibold">{t(ROLE_LABELS[r.role])}</p>
                    <p className="mt-1 text-sm text-white/65">{t(r.text)}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Call to action ---------- */}
        <section className="px-6 py-24 text-center">
          <SplitReveal as="h2" text={t("Ready to start?")} className="text-3xl font-bold tracking-tight sm:text-4xl" />
          <Reveal delay={300} className="mt-8 flex justify-center">
            <Button size="lg" asChild className="h-12 rounded-full bg-gradient-to-r from-primary to-indigo-600 px-8 text-base text-white shadow-lg shadow-primary/30">
              {user ? (
                <Link href="/dashboard">{t("Go to dashboard")} <ArrowRight /></Link>
              ) : (
                <Link href="/login">{t("Log in")} <ArrowRight /></Link>
              )}
            </Button>
          </Reveal>
        </section>
      </main>

      <LandingFooter companyName={companyName} isSetUp={company.isSetUp} />
    </div>
  );
}
