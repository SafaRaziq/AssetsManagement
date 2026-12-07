import Link from "next/link";
import { Boxes } from "lucide-react";
import { createOrganization } from "@/app/onboarding/actions";
import { logout } from "@/app/(auth)/actions";
import { OrganizationForm } from "@/components/organization/organization-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";
import { getMemberships } from "@/lib/org";

export const metadata = { title: "Create your organization" };

export default async function OnboardingPage() {
  const user = await requireUser();
  const memberships = await getMemberships();

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-muted/40 p-6">
      <div className="flex items-center gap-2 text-xl font-semibold">
        <Boxes className="size-6" /> {APP_NAME}
      </div>
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Create your organization</CardTitle>
          <CardDescription>
            An organization is your company&apos;s private workspace. You will be its Owner and can
            invite colleagues afterwards.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          <OrganizationForm action={createOrganization} submitLabel="Create organization" />
          <div className="rounded-md border bg-muted/50 p-3 text-sm text-muted-foreground">
            Joining an existing company instead? Ask its admin to invite <b>{user.email}</b> and open
            the invitation link you receive.
          </div>
          <div className="flex justify-between">
            {memberships.length > 0 ? (
              <Button variant="ghost" asChild><Link href="/dashboard">Back to dashboard</Link></Button>
            ) : <span />}
            <form action={logout}><Button variant="ghost" type="submit">Log out</Button></form>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
