import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Armchair, ArrowLeftRight, ArrowRight, Car, ChartColumn, ClipboardList, Factory, Laptop, Printer, QrCode, Wrench,
} from "lucide-react";
import { FractalGlass } from "@/components/brand/fractal-glass";
import { Button } from "@/components/ui/button";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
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

// The five menu sections of the asset register (same as SECTIONS in lib/assets.ts).
const assetTypes = [
  { icon: Laptop, label: "IT assets" },
  { icon: Car, label: "Company vehicles" },
  { icon: Factory, label: "Machinery" },
  { icon: Armchair, label: "Furniture" },
  { icon: Printer, label: "Office equipment" },
];

const features = [
  {
    icon: ClipboardList,
    title: "Asset register",
    text: "Every company asset with its tag, photo, serial number, purchase details and warranty.",
  },
  {
    icon: ArrowLeftRight,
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

// Example cards in the hero picture (decoration only, not real data).
const previewCards = [
  { icon: Laptop, tag: "AST-00042", name: "Laptop · 14 inch", status: "In use", tone: "bg-emerald-500" },
  { icon: Car, tag: "AST-00108", name: "Pickup truck", status: "Under maintenance", tone: "bg-amber-500" },
  { icon: Printer, tag: "AST-00077", name: "Office printer", status: "Available", tone: "bg-sky-500" },
];

export default async function Home() {
  if (await getCurrentUser()) redirect("/dashboard");
  const company = await getCompanyInfo();
  const companyName = company.name ?? APP_NAME;

  return (
    // brandStyle sets the colour CSS variables; "isolate" keeps the glass layer behind the content.
    <div style={brandStyle(company.brandColor)} className="relative isolate flex flex-1 flex-col">
      <FractalGlass fixed />
      <LandingHeader companyName={companyName} isSetUp={company.isSetUp} />

      <main className="flex-1">
        {/* ---------- Hero ---------- */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-16 pb-20 lg:grid-cols-2 lg:pt-24">
          <div className="text-center lg:text-left">
            <span className="glass-panel inline-flex items-center rounded-full px-3 py-1 text-xs font-medium">
              Internal system · for {companyName} staff
            </span>
            <h1 className="mt-6 text-4xl font-bold tracking-tight text-balance sm:text-6xl">
              {companyName} <span className="text-primary">asset portal</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-lg text-pretty text-foreground/75 lg:mx-0">
              Know where every company asset is, who has it, and what condition it is in.
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
              {company.isSetUp ? (
                <>
                  <Button size="lg" asChild className="shadow-lg">
                    <Link href="/login">Log in <ArrowRight /></Link>
                  </Button>
                  <Button size="lg" variant="outline" asChild className="glass-panel">
                    <Link href="/signup">Request an account</Link>
                  </Button>
                </>
              ) : (
                <Button size="lg" asChild className="shadow-lg">
                  <Link href="/signup">Set up your company <ArrowRight /></Link>
                </Button>
              )}
            </div>
            {company.isSetUp && (
              <p className="mt-4 text-sm text-foreground/70">New here? Sign up and an administrator will approve you.</p>
            )}
          </div>

          {/* Hero picture: a stack of frosted asset cards floating on the glass. */}
          <div aria-hidden className="relative mx-auto hidden h-80 w-full max-w-md sm:block">
            {previewCards.map((c, i) => (
              <div key={c.tag}
                className="glass-panel absolute flex w-72 items-center gap-4 rounded-2xl p-4 transition-transform duration-500 hover:-translate-y-1"
                style={{ top: `${i * 6.5}rem`, left: `${[0, 4.5, 1.5][i]}rem`, rotate: `${[-3, 2, -1][i]}deg` }}>
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <c.icon className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs text-muted-foreground">{c.tag}</p>
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className={`size-2 rounded-full ${c.tone}`} /> {c.status}
                  </p>
                </div>
                <QrCode className="size-8 text-muted-foreground/60" />
              </div>
            ))}
          </div>
        </section>

        {/* ---------- Asset sections strip ---------- */}
        <section className="px-6">
          <ul className="glass-panel mx-auto flex max-w-5xl flex-wrap justify-center gap-x-10 gap-y-4 rounded-2xl px-6 py-6">
            {assetTypes.map((t) => (
              <li key={t.label} className="flex items-center gap-2 text-sm font-medium">
                <t.icon className="size-5 text-primary" /> {t.label}
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- Features ---------- */}
        <section className="mx-auto max-w-6xl px-6 py-20">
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

      <LandingFooter companyName={companyName} />
    </div>
  );
}
