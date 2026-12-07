import Link from "next/link";
import { redirect } from "next/navigation";
import { Boxes, ClipboardCheck, QrCode, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/config";

export default async function Home() {
  if (await getCurrentUser()) redirect("/dashboard");

  const features = [
    { icon: ClipboardCheck, title: "Asset register", text: "IT, vehicles, furniture, machinery — with your own custom fields." },
    { icon: Wrench, title: "Maintenance & disposal", text: "Service history, repair costs and approval workflows." },
    { icon: QrCode, title: "QR labels", text: "Scan an asset to see its details and history instantly." },
  ];

  return (
    <main className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b px-6 py-4">
        <span className="flex items-center gap-2 text-lg font-semibold"><Boxes className="size-5" /> {APP_NAME}</span>
        <div className="flex gap-2">
          <Button variant="ghost" asChild><Link href="/login">Log in</Link></Button>
          <Button asChild><Link href="/signup">Get started</Link></Button>
        </div>
      </header>
      <section className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
        <h1 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">{APP_NAME}</h1>
        <p className="max-w-xl text-lg text-muted-foreground">{APP_DESCRIPTION}</p>
        <Button size="lg" asChild><Link href="/signup">Create your organization</Link></Button>
        <div className="mt-8 grid max-w-4xl gap-6 sm:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="rounded-lg border p-5 text-left">
              <f.icon className="mb-3 size-6" />
              <h2 className="font-semibold">{f.title}</h2>
              <p className="text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
