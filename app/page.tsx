import { Button } from "@/components/ui/button";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/config";

// Temporary landing page (Phase 0). Login/Sign-up arrive in Phase 1.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-4xl font-bold tracking-tight">{APP_NAME}</h1>
      <p className="max-w-md text-muted-foreground">{APP_DESCRIPTION}</p>
      <div className="flex gap-3">
        <Button disabled>Sign up (Phase 1)</Button>
        <Button variant="outline" disabled>
          Log in (Phase 1)
        </Button>
      </div>
    </main>
  );
}
