import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Link problem" };

export default function AuthErrorPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">This link is invalid or has expired</h1>
      <p className="max-w-md text-muted-foreground">
        Confirmation links can only be used once. Try logging in, or sign up again to get a new link.
      </p>
      <Button asChild><Link href="/login">Go to login</Link></Button>
    </main>
  );
}
