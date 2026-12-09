import { Boxes } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The logo square: the Boxes icon on the brand colour. Used next to the company
 * name in the sidebar, the landing page header and the login / sign-up pages.
 * To change the logo everywhere, change it here.
 */
export function BrandMark({ large = false, className }: { large?: boolean; className?: string }) {
  return (
    <span className={cn(
      "flex shrink-0 items-center justify-center bg-primary text-primary-foreground",
      large ? "size-10 rounded-lg shadow-lg" : "size-8 rounded-md",
      className,
    )}>
      <Boxes className={large ? "size-5" : "size-4"} />
    </span>
  );
}
