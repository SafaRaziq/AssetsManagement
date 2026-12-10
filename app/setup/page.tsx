import { redirect } from "next/navigation";
import { Ban, UserPlus } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { setupCompany } from "@/app/setup/actions";
import { AuthShell } from "@/components/brand/auth-shell";
import { OrganizationForm } from "@/components/organization/organization-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";
import { getCompanyInfo, getCurrentOrg } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Set up" };

/**
 * Logged-in users who are not active members of the company end up here.
 * - The company is not set up yet (brand-new installation): set it up now;
 *   this first user becomes the Administrator (Owner).
 * - The company exists: they have no access (or are suspended). Only an
 *   Administrator can add them, so we just say so.
 */
export default async function SetupPage() {
  const user = await requireUser();
  if (await getCurrentOrg()) redirect("/dashboard");
  const company = await getCompanyInfo();
  const companyName = company.name ?? APP_NAME;

  if (!company.isSetUp) {
    return (
      <AuthShell companyName={companyName} color={company.brandColor}>
        <Card>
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
        </Card>
      </AuthShell>
    );
  }

  // RLS lets a user read their OWN membership row.
  const supabase = await createClient();
  const { data: membership } = await supabase.from("organization_members").select("status").eq("user_id", user.id).maybeSingle();

  const content = membership?.status === "suspended"
    ? {
        icon: Ban, title: "Account suspended",
        text: <>Your account <b>{user.email}</b> is suspended in {companyName}. Ask an administrator to reactivate it.</>,
      }
    : {
        icon: UserPlus, title: "No access yet",
        text: <>Your account <b>{user.email}</b> is not a user of {companyName}. Ask an administrator to add you, or
          open the invitation link you received.</>,
      };

  return (
    <AuthShell companyName={companyName} color={company.brandColor}>
      <Card>
        <CardHeader>
          <span className="mb-2 flex size-11 items-center justify-center rounded-full bg-primary/15 text-primary">
            <content.icon className="size-5" />
          </span>
          <CardTitle>{content.title}</CardTitle>
          <CardDescription>{content.text}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          <form action={logout}><Button variant="outline" type="submit" className="w-full">Log out</Button></form>
        </CardContent>
      </Card>
    </AuthShell>
  );
}
