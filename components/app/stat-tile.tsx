import { Tr } from "@/components/i18n/tr";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * One headline number with a label above and a short note below.
 * Used on the Dashboard, Maintenance and Disposals pages.
 * A text label / note is an English key, translated by <Tr> (lib/i18n).
 */
export function StatTile({ label, value, note }: { label: string; value: string; note?: React.ReactNode }) {
  return (
    <Card className="gap-2">
      <CardHeader>
        <CardDescription><Tr>{label}</Tr></CardDescription>
        <CardTitle className="text-2xl font-semibold">{value}</CardTitle>
      </CardHeader>
      {note && <CardContent className="text-xs text-muted-foreground">{typeof note === "string" ? <Tr>{note}</Tr> : note}</CardContent>}
    </Card>
  );
}
