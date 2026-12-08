import { APP_NAME } from "@/lib/config";

/** Bottom bar of the public landing page. */
export function LandingFooter({ companyName }: { companyName: string }) {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-6 py-6 text-sm text-muted-foreground sm:flex-row">
        <span>© {new Date().getFullYear()} {companyName}</span>
        <span>Asset management system · {APP_NAME}</span>
      </div>
    </footer>
  );
}
