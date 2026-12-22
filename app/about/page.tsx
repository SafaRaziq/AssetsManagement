import { BadgeCheck, Eye, FileSearch, ShieldCheck, UserRound } from "lucide-react";
import { NexusGlyph } from "@/components/brand/brand-mark";
import { CreamSheet, Eyebrow, NumberedList, PillLink } from "@/components/landing/parts";
import { PublicShell } from "@/components/landing/public-shell";
import { Reveal, SplitReveal } from "@/components/landing/reveal";
import { getCurrentUser } from "@/lib/auth";
import { APP_NAME, APP_SHORT_NAME } from "@/lib/config";
import { getT } from "@/lib/i18n/server";
import { getCompanyInfo } from "@/lib/org";
import { ROLE_LABELS } from "@/lib/permissions";

/*
 * Public About page ("/about"), same design as the landing page (fractal glass +
 * frosted sheets, light and dark mode; frame in components/landing/public-shell.tsx):
 *   1. What is Nexus? with an arch holding the logo and a turning text badge
 *   2. The life of an asset (sheet): numbered list 01-04
 *   3. One system, five roles: one frosted "access pass" card per role
 *   4. Call to action (sheet)
 * Logged-in users may open it too (then the button goes to the dashboard).
 * It is listed in PUBLIC_PATHS in lib/supabase/proxy.ts, so no login is needed.
 */

export const metadata = { title: "About" };

const steps = [
  { title: "Register", tag: "QR labels", text: "Add the asset with its tag, photo, serial number and purchase details. Print a QR label." },
  { title: "Assign", tag: "Full history", text: "Give it to an employee and a room. Every move is kept in the history." },
  { title: "Maintain", tag: "Photos & costs", text: "Record repairs and services with costs, vendors and before / after photos." },
  { title: "Return or retire", tag: "With approval", text: "Staff return assets to HQ; old assets are disposed of after approval." },
];

// The 5 roles: icon, one-line summary and a short code for the card.
const roles = [
  { icon: ShieldCheck, role: "admin", code: "ADM", text: "Runs the system: users, roles, settings and approvals." },
  { icon: BadgeCheck, role: "asset_manager", code: "ICT", text: "Registers, assigns and repairs assets every day." },
  { icon: UserRound, role: "staff", code: "STF", text: "Sees and requests equipment, and returns it." },
  { icon: Eye, role: "viewer", code: "MGT", text: "Follows the dashboard and reports." },
  { icon: FileSearch, role: "auditor", code: "AUD", text: "Checks records and history for audits." },
] as const;

/** A row of thin and thick bars that looks like a barcode (decoration only). */
function Barcode() {
  const bars = [1, 2, 1, 1, 3, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1];
  return (
    <span aria-hidden className="flex h-5 items-stretch gap-[2px]">
      {bars.map((w, i) => <span key={i} className="bg-navy" style={{ width: w }} />)}
    </span>
  );
}

/** A badge whose text runs round a circle and turns slowly (SVG textPath + .spin-slow). */
function TextBadge({ text }: { text: string }) {
  return (
    <div aria-hidden className="relative size-32 rounded-full bg-cream text-navy shadow-xl sm:size-36">
      <svg viewBox="0 0 100 100" className="spin-slow absolute inset-0 size-full">
        <defs>
          <path id="badge-circle" d="M50,50 m-37,0 a37,37 0 1,1 74,0 a37,37 0 1,1 -74,0" />
        </defs>
        <text className="font-label" fontSize="8.5" fontWeight="700" letterSpacing="2.2" fill="currentColor">
          <textPath href="#badge-circle">{text}</textPath>
        </text>
      </svg>
      <span className="absolute inset-0 m-auto size-9 rounded-full bg-primary" />
    </div>
  );
}

export default async function AboutPage() {
  const [company, user, t] = await Promise.all([getCompanyInfo(), getCurrentUser(), getT()]);
  const companyName = company.name ?? APP_NAME;

  return (
    <PublicShell companyName={companyName} isSetUp={company.isSetUp} brandColor={company.brandColor}>
      {/* ---------- 1. What is Nexus? ---------- */}
      <section className="overflow-hidden">
        <div className="mx-auto grid max-w-7xl gap-16 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <div>
            <Eyebrow>{t("About")}</Eyebrow>
            <SplitReveal as="h1" text={t("What is {app}?", { app: APP_SHORT_NAME })}
              className="mt-6 block font-display text-7xl leading-[0.9] uppercase sm:text-9xl" />
            <Reveal delay={300}>
              <p className="mt-8 max-w-xl text-lg text-ink/75">
                {t("{app} keeps every asset of {company} in one place: laptops, vehicles, machinery, furniture and office equipment.", { app: APP_NAME, company: companyName })}
              </p>
              <p className="mt-4 max-w-xl text-lg text-ink/75">
                {t("Everyone can see what the company owns, who is using it, where it is and when it needs a service, instead of searching through spreadsheets.")}
              </p>
            </Reveal>
          </div>

          {/* an arch in the company colour with the logo, and the turning badge on its edge */}
          <Reveal delay={200} className="relative mx-auto w-full max-w-sm">
            <div className="flex aspect-[3/4] flex-col items-center justify-center rounded-t-full bg-primary text-primary-foreground">
              <NexusGlyph className="size-1/2" />
              <p className="mt-6 font-label text-[11px] font-bold tracking-[0.25em] uppercase">
                {t("Register · Assign · Maintain · Return")}
              </p>
            </div>
            <div className="absolute top-1/3 -right-6 sm:-right-12">
              <TextBadge text={`${t("Every asset.")} ${t("One place.")} · ${t("Every asset.")} ${t("One place.")} ·`.toUpperCase()} />
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------- 2. The life of an asset ---------- */}
      <CreamSheet>
        <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
          <Eyebrow>{t("How it works")}</Eyebrow>
          <SplitReveal as="h2" text={t("The life of an asset")}
            className="mt-6 block font-display text-6xl leading-[0.95] uppercase sm:text-8xl" />
          <div className="mt-16">
            <NumberedList items={steps.map((s) => ({ title: t(s.title), text: t(s.text), tag: t(s.tag) }))} />
          </div>
        </div>
      </CreamSheet>

      {/* ---------- 3. One system, five roles: "access pass" cards ---------- */}
      <section>
        <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
          <Eyebrow>{t("The team")}</Eyebrow>
          <SplitReveal as="h2" text={t("One system, five roles")}
            className="mt-6 block font-display text-6xl leading-[0.95] uppercase sm:text-8xl" />
          <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {roles.map((r, i) => (
              <Reveal key={r.role} delay={i * 100}>
                <div className="glass-sheet sheet-light flex h-full flex-col overflow-hidden rounded-2xl text-navy">
                  <div className="flex items-center justify-between bg-primary px-4 py-2 text-primary-foreground font-label text-[10px] font-bold tracking-[0.2em] uppercase">
                    <span>{APP_SHORT_NAME} · {t("Access pass")}</span>
                    <span>{String(i + 1).padStart(2, "0")}</span>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <r.icon className="size-6" />
                    <p className="mt-4 font-display text-3xl leading-none uppercase">{t(ROLE_LABELS[r.role])}</p>
                    <p className="mt-2 flex-1 text-sm text-navy/70">{t(r.text)}</p>
                    <div className="mt-5 flex items-center justify-between border-t border-dashed border-navy/30 pt-3 font-label text-[11px] font-bold tracking-[0.15em]">
                      <span>{APP_SHORT_NAME.slice(0, 3).toUpperCase()}-{r.code}</span>
                      <Barcode />
                    </div>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- 4. Call to action ---------- */}
      <CreamSheet>
        <div className="mx-auto flex max-w-5xl flex-col items-center px-5 py-24 text-center sm:py-32">
          <SplitReveal as="h2" text={t("Ready to start?")}
            className="block font-display text-6xl leading-[0.95] uppercase sm:text-8xl" />
          <Reveal delay={300} className="mt-10">
            {user
              ? <PillLink href="/dashboard" tone="navy">{t("Go to dashboard")}</PillLink>
              : <PillLink href="/login" tone="navy">{t("Log in")}</PillLink>}
          </Reveal>
        </div>
      </CreamSheet>
      <div className="h-20" />
    </PublicShell>
  );
}
