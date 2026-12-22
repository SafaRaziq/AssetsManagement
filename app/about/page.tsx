import Link from "next/link";
import { ArrowRight, BadgeCheck, Eye, FileSearch, ShieldCheck, UserRound } from "lucide-react";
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
 * Public About page ("/about"): explains what the system is, the life of an
 * asset in 4 steps and the 5 roles. Same calm style as the landing page.
 * Logged-in users may open it too (then the button goes to the dashboard).
 * It is listed in PUBLIC_PATHS in lib/supabase/proxy.ts, so no login is needed.
 * Animations: see components/landing/reveal.tsx. Texts: t() + lib/i18n/ms.ts.
 */

export const metadata = { title: "About" };

// The life of an asset, in 4 steps.
const steps = [
  { title: "Register", text: "Add the asset with its tag, photo, serial number and purchase details. Print a QR label." },
  { title: "Assign", text: "Give it to an employee and a room. Every move is kept in the history." },
  { title: "Maintain", text: "Record repairs and services with costs, vendors and before / after photos." },
  { title: "Return or retire", text: "Staff return assets to HQ; old assets are disposed of after approval." },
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
      <FractalGlass fixed quiet />
      <LandingHeader companyName={companyName} isSetUp={company.isSetUp} />

      <main className="flex-1">
        {/* ---------- Intro ---------- */}
        <section className="mx-auto max-w-3xl px-6 pt-24 pb-20 text-center sm:pt-32">
          <Reveal>
            <p className="text-xs font-semibold tracking-[0.25em] text-muted-foreground uppercase">{t("About")}</p>
          </Reveal>
          <SplitReveal as="h1" text={t("What is {app}?", { app: APP_SHORT_NAME })}
            className="mt-6 block text-4xl font-bold tracking-tight sm:text-6xl" />
          <Reveal delay={300}>
            <p className="mt-8 text-lg leading-relaxed text-muted-foreground">
              {t("{app} keeps every asset of {company} in one place: laptops, vehicles, machinery, furniture and office equipment.", { app: APP_NAME, company: companyName })}
            </p>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              {t("Everyone can see what the company owns, who is using it, where it is and when it needs a service, instead of searching through spreadsheets.")}
            </p>
          </Reveal>
        </section>

        {/* ---------- The life of an asset: 4 numbered steps ---------- */}
        <section className="mx-auto max-w-6xl px-6 pb-24">
          <SplitReveal as="h2" text={t("The life of an asset")} className="block text-center text-3xl font-bold tracking-tight" />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => (
              <Reveal key={s.title} delay={i * 120}>
                <div className="glass-panel h-full rounded-2xl p-6">
                  <span className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 font-semibold">{t(s.title)}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t(s.text)}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ---------- The 5 roles ---------- */}
        <section className="mx-auto max-w-6xl px-6 pb-24">
          <SplitReveal as="h2" text={t("One system, five roles")} className="block text-center text-3xl font-bold tracking-tight" />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {roles.map((r, i) => (
              <Reveal key={r.role} delay={i * 100}>
                <div className="glass-panel h-full rounded-2xl p-5">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <r.icon className="size-5" />
                  </span>
                  <p className="mt-4 font-semibold">{t(ROLE_LABELS[r.role])}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t(r.text)}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ---------- Call to action ---------- */}
        <section className="px-6 pb-28 text-center">
          <SplitReveal as="h2" text={t("Ready to start?")} className="block text-3xl font-bold tracking-tight" />
          <Reveal delay={300} className="mt-8 flex justify-center">
            <Button size="lg" asChild className="h-11 rounded-full px-7">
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
