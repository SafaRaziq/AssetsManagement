import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Tr } from "@/components/i18n/tr";

/** The small "← All assets" link at the top of a page, back to where you came from (text translated by <Tr>). */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground print:hidden">
      <ArrowLeft className="size-4" /> {typeof children === "string" ? <Tr>{children}</Tr> : children}
    </Link>
  );
}
