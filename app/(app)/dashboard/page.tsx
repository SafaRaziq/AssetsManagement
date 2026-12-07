import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrg } from "@/lib/org";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { organization, role } = await requireOrg();
  const supabase = await createClient();

  // head: true = only count rows, don't download them.
  const { count: memberCount } = await supabase
    .from("organization_members")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("status", "active");

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{organization.name}</h1>
        <p className="text-muted-foreground">Dashboard — asset statistics arrive in Phase 8.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Your role</CardDescription>
            <CardTitle className="text-xl">{ROLE_LABELS[role]}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Active members</CardDescription>
            <CardTitle className="text-xl">{memberCount ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Currency · Asset tag format</CardDescription>
            <CardTitle className="text-xl">
              {organization.currency} · {organization.asset_tag_prefix}-00001
            </CardTitle>
          </CardHeader>
        </Card>
      </div>
    </div>
  );
}
