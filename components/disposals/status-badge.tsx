import { Badge } from "@/components/ui/badge";
import { DISPOSAL_STATUS_COLORS, DISPOSAL_STATUS_LABELS, type DisposalStatus } from "@/lib/disposal";
import { cn } from "@/lib/utils";

/** Coloured badge for a disposal request's status ("Waiting for approval", …). */
export function DisposalStatusBadge({ status }: { status: DisposalStatus }) {
  return (
    <Badge variant="outline" className={cn("border-transparent", DISPOSAL_STATUS_COLORS[status])}>
      {DISPOSAL_STATUS_LABELS[status]}
    </Badge>
  );
}
