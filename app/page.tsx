import { redirect } from "next/navigation";
import Link from "next/link";
import { HeroWord } from "@/components/landing/hero-word";
import { CreamSheet, Eyebrow, NumberedList, PillLink, Ribbon } from "@/components/landing/parts";
import { PublicShell } from "@/components/landing/public-shell";
import { Reveal, SplitReveal } from "@/components/landing/reveal";
import { SECTIONS } from "@/lib/assets";
import { getCurrentUser } from "@/lib/auth";
import { APP_NAME, APP_SHORT_NAME } from "@/lib/config";
import { getT } from "@/lib/i18n/server";
import { getCompanyInfo } from "@/lib/org";
import { ROLES, ROLE_LABELS } from "@/lib/permissions";

/*
 * Public landing page ("/"): the company's asset portal.
 * - Logged-in users are sent straight to their dashboard.
 * - Everyone else sees what the system is for, "Log in" and "Sign up".
 * - Before the company is set up (brand-new installation) it shows "Set up".
 * Design: the fractal glass of the login page behind the whole page (PublicShell;
 * pale in light mode, navy in dark mode) with frosted sheets on top, the company
 * colour as the only accent (components/landing/):
 *   1. Hero: the giant product name with an arch, a glass strip with numbers + buttons
 *   2. Two tilted ribbons with the asset groups and what the system does
 *   3. Features (sheet): numbered list 01-04
 *   4. The team: the 5 roles
 *   5. Call to action (sheet)
 * All texts go through t() (Malay in lib/i18n/ms.ts): the BM / EN button switches.
 */

const features = [
  { title: "Asset register", tag: "QR labels", text: "Every company asset with its tag, photo, serial number, purchase details and warranty." },
  { title: "Assign & relocate", tag: "Full history", text: "See who holds each asset and where it is, with a full history of every move." },
  { title: "Maintenance & disposal", tag: "With approval", text: "Record repairs and services, and retire assets through an approval step." },
  { title: "Dashboard & reports", tag: "Excel · CSV", text: "Assets by status, department and category, total value and warranty alerts." },
];

// The numbers next to the buttons in the hero. They describe the system itself.
const facts = [
  { value: String(SECTIONS.length), label: "asset groups" },
  { value: "5", label: "user roles" },
  { value: "2", label: "languages" },
];

// The words on the second ribbon.
const ribbonWords = ["QR labels", "Full history", "Maintenance", "Asset requests", "Returns", "Reports"];

export default async function Home() {
  if (await getCurrentUser()) redirect("/dashboard");
  const company = await getCompanyInfo();
  const companyName = company.name ?? APP_NAME;
  const t = await getT();

  return (
    <PublicShell companyName={companyName} isSetUp={company.isSetUp} brandColor={company.brandColor}>
      {/* ---------- 1. Hero ---------- */}
      <section className="overflow-hidden">
        <div className="mx-auto max-w-7xl px-5 pt-8 sm:px-8">
          <div className="flex justify-between gap-4 font-label text-[11px] font-bold tracking-[0.2em] text-ink/60 uppercase">
            <span>{companyName} · {t("Asset portal")}</span>
            <span className="hidden md:inline">{t("Register · Assign · Maintain · Return")}</span>
          </div>

          <div className="mt-32 text-center sm:mt-40">
            <HeroWord word={APP_SHORT_NAME} />
          </div>
          <p className="mt-6 text-center font-label text-xs tracking-wide text-ink/70 sm:text-right">
            {t("Know where every company asset is, who has it, and what condition it is in.")}
          </p>

          {/* frosted glass strip: slogan, numbers, buttons */}
          <div className="glass-panel mt-10 grid gap-8 rounded-3xl p-6 sm:p-8 lg:grid-cols-[1fr_auto_auto] lg:items-center lg:gap-12">
            <p className="font-display text-4xl leading-none uppercase sm:text-5xl">
              <span className="block">{t("Every asset.")}</span>
              <span className="block">{t("One place.")}</span>
            </p>
            {/* a few big numbers, separated by thin lines */}
            <dl className="flex divide-x divide-ink/15">
              {facts.map((f) => (
                <div key={f.label} className="flex flex-col-reverse px-5 first:pl-0">
                  <dt className="mt-1 font-label text-[10px] font-bold tracking-[0.2em] text-ink/60 uppercase">{t(f.label)}</dt>
                  <dd className="font-display text-5xl leading-none">{f.value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap items-center gap-3">
              {company.isSetUp ? (
                <>
                  <PillLink href="/about" tone="ghost">{t("What is {app}?", { app: APP_SHORT_NAME })}</PillLink>
                  <PillLink href="/login">{t("Log in")}</PillLink>
                </>
              ) : (
                <PillLink href="/signup">{t("Set up your company")}</PillLink>
              )}
            </div>
          </div>
        </div>

        {/* ---------- 2. Tilted ribbons ---------- */}
        <div id="asset-groups" className="scroll-mt-16 py-20 sm:py-28">
          <h2 className="sr-only">{t("Asset groups")}</h2>
          <Ribbon words={SECTIONS.map((s) => t(s.label))} tone="brand" tilt={-3} />
          <div className="mt-4">
            <Ribbon words={ribbonWords.map((w) => t(w))} tone="ink" tilt={1.5} reverse />
          </div>
        </div>
      </section>

      {/* ---------- 3. Features ---------- */}
      <CreamSheet id="features">
        <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
          <Eyebrow>{t("Features")}</Eyebrow>
          <div className="mt-6 grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-end">
            <SplitReveal as="h2" text={t("From purchase to disposal")}
              className="block font-display text-6xl leading-[0.95] uppercase sm:text-8xl" />
            <Reveal delay={200}>
              <p className="text-lg text-navy/70">
                {t("One register for laptops, vehicles, machinery, furniture and office equipment, with the full story of every asset.")}
              </p>
            </Reveal>
          </div>
          <div className="mt-16">
            <NumberedList items={features.map((f) => ({ title: t(f.title), text: t(f.text), tag: t(f.tag) }))} />
          </div>
        </div>
      </CreamSheet>

      {/* ---------- 4. The team ---------- */}
      <section>
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-24 sm:px-8 sm:py-32 lg:grid-cols-2 lg:items-end">
          <div>
            <Eyebrow>{t("The team")}</Eyebrow>
            <SplitReveal as="h2" text={t("Built for the whole team")}
              className="mt-6 block font-display text-6xl leading-[0.95] uppercase sm:text-8xl" />
          </div>
          <Reveal delay={200}>
            <p className="text-lg text-ink/70">
              {t("Administrators, ICT Officers, staff, management and auditors each see exactly what they need, in English or Bahasa Melayu.")}
            </p>
            <ul className="mt-6 flex flex-wrap gap-2">
              {ROLES.map((role) => (
                <li key={role} className="glass-panel rounded-full px-4 py-1.5 font-label text-[11px] font-bold tracking-[0.12em] uppercase">
                  {t(ROLE_LABELS[role])}
                </li>
              ))}
            </ul>
            <PillLink href="/about" tone="ghost" className="mt-8">{t("Learn more about {app}", { app: APP_SHORT_NAME })}</PillLink>
          </Reveal>
        </div>
      </section>

      {/* ---------- 5. Call to action ---------- */}
      <CreamSheet>
        <div className="mx-auto flex max-w-5xl flex-col items-center px-5 py-24 text-center sm:py-32">
          <Eyebrow>{APP_NAME}</Eyebrow>
          <SplitReveal as="h2" text={t("Ready to find any asset in seconds?")}
            className="mt-6 block font-display text-5xl leading-[0.95] text-balance uppercase sm:text-7xl" />
          <Reveal delay={300} className="mt-10 flex flex-col items-center gap-4 sm:flex-row">
            <PillLink href="/login" tone="navy">{t("Log in")}</PillLink>
            {company.isSetUp && (
              <Link href="/signup" className="font-label text-xs font-bold tracking-[0.15em] uppercase underline-offset-4 hover:underline">
                {t("New here? Create an account")}
              </Link>
            )}
          </Reveal>
        </div>
      </CreamSheet>
      <div className="h-20" />
    </PublicShell>
  );
}
