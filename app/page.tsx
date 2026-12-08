import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Armchair, ArrowLeftRight, ArrowRight, Car, ChartColumn, ClipboardList, Factory, Laptop, Printer, Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { getCurrentUser } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";
import { getCompanyInfo } from "@/lib/org";

/*
 * Public landing page ("/"): the company's asset portal.
 * - Logged-in users are sent straight to their dashboard.
 * - Everyone else sees the company name, what the system is for and "Log in".
 * - Before the company is set up (brand-new installation) it shows "Set up".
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

export default async function Home() {
  if (await getCurrentUser()) redirect("/dashboard");
  const company = await getCompanyInfo();
  const companyName = company.name ?? APP_NAME;

  return (
    <div className="flex flex-1 flex-col">
      <LandingHeader companyName={companyName} />

      <main className="flex-1">
        {/* ---------- Hero ---------- */}
        <section className="relative overflow-hidden">
          {/* Soft background glow in the brand colour (purely decorative) */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-[420px] max-w-4xl rounded-full bg-primary/15 blur-3xl"
          />
          <div className="mx-auto max-w-4xl px-6 pt-20 pb-16 text-center sm:pt-28">
            <span className="inline-flex items-center rounded-full border bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
              Internal system · for {companyName} staff
            </span>
            <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">
              {companyName} <span className="text-primary">asset portal</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground text-pretty">
              Know where every company asset is, who has it, and what condition it is in.
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              {company.isSetUp ? (
                <Button size="lg" asChild>
                  <Link href="/login">Log in <ArrowRight /></Link>
                </Button>
              ) : (
                <Button size="lg" asChild>
                  <Link href="/signup">Set up your company <ArrowRight /></Link>
                </Button>
              )}
            </div>
            {company.isSetUp && (
              <p className="mt-4 text-sm text-muted-foreground">No account? Ask your administrator to add you.</p>
            )}
          </div>
        </section>

        {/* ---------- Asset sections strip ---------- */}
        <section className="border-y bg-muted/40">
          <ul className="mx-auto flex max-w-5xl flex-wrap justify-center gap-x-10 gap-y-4 px-6 py-8">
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
              <div key={f.title} className="rounded-xl border bg-card p-6">
                <span className="mb-4 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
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
