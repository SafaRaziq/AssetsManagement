import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Armchair,
  ArrowLeftRight,
  ArrowRight,
  Building2,
  Car,
  ChartColumn,
  Check,
  ClipboardList,
  Factory,
  FileSpreadsheet,
  History,
  Laptop,
  Lock,
  Printer,
  QrCode,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { ProductPreview } from "@/components/landing/product-preview";
import { getCurrentUser } from "@/lib/auth";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/config";

/*
 * Public landing page ("/").
 * - Logged-in users are sent straight to their dashboard.
 * - Everyone else sees the marketing page below.
 * All content is static data in the arrays below, so it is easy to edit.
 */

// Kinds of assets the system can track (shown as a strip under the hero).
const assetTypes = [
  { icon: Laptop, label: "IT equipment" },
  { icon: Car, label: "Vehicles" },
  { icon: Armchair, label: "Furniture" },
  { icon: Printer, label: "Office equipment" },
  { icon: Factory, label: "Machinery" },
];

// Main features: one card per module of the system.
const features = [
  {
    icon: ClipboardList,
    title: "Asset register",
    text: "One place for every asset, with auto-generated tags, photos, warranty dates and custom fields per category.",
  },
  {
    icon: ArrowLeftRight,
    title: "Check-out & check-in",
    text: "Assign assets to staff and see the full history of who had what, and when.",
  },
  {
    icon: Wrench,
    title: "Maintenance",
    text: "Record scheduled services and repairs with vendor and cost, so nothing is forgotten.",
  },
  {
    icon: Trash2,
    title: "Disposal workflow",
    text: "Request → approve → dispose. Retiring an asset always goes through the right people.",
  },
  {
    icon: QrCode,
    title: "QR code labels",
    text: "Print a label for each asset. Scan it with a phone to open the asset's details instantly.",
  },
  {
    icon: ChartColumn,
    title: "Dashboard & reports",
    text: "Assets by status, department and category, total value and warranty alerts. Export to CSV or Excel.",
  },
  {
    icon: FileSpreadsheet,
    title: "Bulk import",
    text: "Already have a spreadsheet? Import your existing asset list from Excel or CSV in one go.",
  },
  {
    icon: History,
    title: "Audit log",
    text: "Every change is recorded: who changed what, and when.",
  },
];

// The three steps to start using the product.
const steps = [
  {
    icon: Building2,
    title: "Create your organization",
    text: "Sign up and create a workspace for your company. You become its Owner.",
  },
  {
    icon: UserPlus,
    title: "Invite your team",
    text: "Invite colleagues by email and give each one a role.",
  },
  {
    icon: ClipboardList,
    title: "Register your assets",
    text: "Add assets one by one or import them, then assign, maintain and track them.",
  },
];

// The four roles inside an organization and what each can do.
const roles = [
  { name: "Owner", text: "Full control of the organization: settings, members, roles and all assets." },
  { name: "Admin", text: "Manages members, invitations, master data and all assets." },
  { name: "Asset manager", text: "Creates and updates assets, handles assignments, maintenance and disposals." },
  { name: "Staff", text: "Sees the assets assigned to them and submits requests." },
];

// Security points shown in the dark "Security" section.
const securityPoints = [
  "Each company's data is isolated: users only ever see their own organization's records.",
  "Rules are enforced inside the database itself (Row Level Security), not just in the app.",
  "Role-based permissions decide who can view, edit, assign or dispose of assets.",
  "Important workflows run as single, all-or-nothing database transactions.",
];

export default async function Home() {
  if (await getCurrentUser()) redirect("/dashboard");

  return (
    <div className="flex flex-1 flex-col">
      <LandingHeader />

      <main className="flex-1">
        {/* ---------- Hero ---------- */}
        <section className="relative overflow-hidden">
          {/* Soft background glow (purely decorative) */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-[480px] max-w-4xl rounded-full bg-gradient-to-br from-blue-200/60 via-emerald-100/40 to-transparent blur-3xl dark:from-blue-500/20 dark:via-emerald-500/10"
          />
          <div className="mx-auto max-w-6xl px-6 pt-20 pb-16 text-center sm:pt-28">
            <span className="inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
              <ShieldCheck className="size-3.5" /> Multi-company · secure by design
            </span>
            <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-bold tracking-tight text-balance sm:text-6xl">
              Know where every asset is, who has it, and what it&apos;s worth
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground text-pretty">
              {APP_DESCRIPTION}
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button size="lg" asChild>
                <Link href="/signup">
                  Create your organization <ArrowRight />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/login">Log in</Link>
              </Button>
            </div>
          </div>

          <div className="mx-auto max-w-5xl px-6 pb-20">
            <ProductPreview />
          </div>
        </section>

        {/* ---------- Asset types strip ---------- */}
        <section className="border-y bg-muted/40">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-6 py-10">
            <p className="text-sm font-medium text-muted-foreground">Track any kind of asset</p>
            <ul className="flex flex-wrap justify-center gap-x-10 gap-y-4">
              {assetTypes.map((t) => (
                <li key={t.label} className="flex items-center gap-2 text-sm font-medium">
                  <t.icon className="size-5 text-muted-foreground" /> {t.label}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------- Features ---------- */}
        <section id="features" className="scroll-mt-16">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <SectionHeading
              eyebrow="Features"
              title="Everything across an asset's life cycle"
              text="From the day an asset is purchased to the day it is disposed of, every step is recorded."
            />
            <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {features.map((f) => (
                <div key={f.title} className="rounded-xl border bg-card p-6 transition-shadow hover:shadow-md">
                  <span className="mb-4 flex size-10 items-center justify-center rounded-lg bg-primary/5">
                    <f.icon className="size-5" />
                  </span>
                  <h3 className="font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- How it works ---------- */}
        <section id="how-it-works" className="scroll-mt-16 border-y bg-muted/40">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <SectionHeading
              eyebrow="How it works"
              title="Up and running in three steps"
              text="No installation. Your company gets its own private workspace in minutes."
            />
            <ol className="mt-14 grid gap-8 md:grid-cols-3">
              {steps.map((s, i) => (
                <li key={s.title} className="relative rounded-xl border bg-background p-6">
                  <span className="absolute -top-3 left-6 rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">
                    Step {i + 1}
                  </span>
                  <s.icon className="mt-2 mb-4 size-6" />
                  <h3 className="font-semibold">{s.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- Roles ---------- */}
        <section id="roles" className="scroll-mt-16">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <SectionHeading
              eyebrow="Roles"
              title="The right access for every person"
              text="Each member of an organization has one role, which decides what they can see and do."
            />
            <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {roles.map((r) => (
                <div key={r.name} className="rounded-xl border p-6">
                  <Users className="mb-4 size-5 text-muted-foreground" />
                  <h3 className="font-semibold">{r.name}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{r.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Security ---------- */}
        <section id="security" className="scroll-mt-16 px-6 pb-24">
          <div className="mx-auto grid max-w-6xl gap-10 rounded-2xl bg-zinc-950 p-8 dark:border dark:bg-zinc-900 text-zinc-50 sm:p-12 lg:grid-cols-2">
            <div>
              <Lock className="mb-4 size-8 text-emerald-400" />
              <h2 className="text-3xl font-bold tracking-tight">Your data stays yours</h2>
              <p className="mt-4 text-zinc-400">
                {APP_NAME} serves many companies from one system, so keeping each company&apos;s data
                separate is the most important rule in the design.
              </p>
            </div>
            <ul className="space-y-4">
              {securityPoints.map((point) => (
                <li key={point} className="flex gap-3">
                  <Check className="mt-0.5 size-5 shrink-0 text-emerald-400" />
                  <span className="text-zinc-300">{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------- Final call to action ---------- */}
        <section className="border-t">
          <div className="mx-auto max-w-3xl px-6 py-24 text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Start managing your assets today
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Create your organization, invite your team and register your first asset in minutes.
            </p>
            <Button size="lg" className="mt-8" asChild>
              <Link href="/signup">
                Get started with {APP_NAME} <ArrowRight />
              </Link>
            </Button>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}

/** Small reusable heading used at the top of each section. */
function SectionHeading({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-bold tracking-tight text-balance sm:text-4xl">{title}</h2>
      <p className="mt-4 text-muted-foreground text-pretty">{text}</p>
    </div>
  );
}
