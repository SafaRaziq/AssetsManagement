import { redirect } from "next/navigation";
import { Boxes } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { setupCompany } from "@/app/setup/actions";
import { OrganizationForm } from "@/components/organization/organization-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";
import { getCompanyInfo, getCurrentOrg } from "@/lib/org";

export const metadata = { title: "Set up" };

/**
 * Logged-in users who are not members of the company end up here.
 * - The company is not set up yet (brand-new installation): set it up now;
 *   this first user becomes the Administrator (Owner).
 * - The company exists: this account has no access (never added, removed or
 *   suspended), so only an administrator can help.
 */
export default async function SetupPage() {
  const user = await requireUser();
  if (await getCurrentOrg()) redirect("/dashboard");
  const company = await getCompanyInfo();

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-muted/40 p-6">
      <div className="flex items-center gap-2 text-xl font-semibold">
        <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Boxes className="size-4" />
        </span>
        {company.name ?? APP_NAME}
      </div>
      <Card className="w-full max-w-lg">
        {company.isSetUp ? (
          <>
            <CardHeader>
              <CardTitle>No access yet</CardTitle>
              <CardDescription>
                Your account <b>{user.email}</b> is not an active user of {company.name}. Ask an
                administrator to add you, or open the invitation link you received.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={logout}><Button variant="outline" type="submit" className="w-full">Log out</Button></form>
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader>
              <CardTitle>Set up your company</CardTitle>
              <CardDescription>
                This is done once. You become the Administrator and can add your colleagues afterwards.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              <OrganizationForm action={setupCompany} submitLabel="Set up company" />
              <form action={logout} className="flex justify-end">
                <Button variant="ghost" type="submit">Log out</Button>
              </form>
            </CardContent>
          </>
        )}
      </Card>
    </main>
  );
}
