import Link from "next/link";
import { redirect } from "next/navigation";
import { Ban, Clock, UserPlus } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { askForAccess, setupCompany } from "@/app/setup/actions";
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
 * - The company exists: they signed up and wait for an Administrator's approval,
 *   were declined, are suspended, or have no access at all (then they can ask).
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

  // RLS lets a user read their OWN membership row and their OWN access request.
  const supabase = await createClient();
  const [{ data: membership }, { data: request }] = await Promise.all([
    supabase.from("organization_members").select("status").eq("user_id", user.id).maybeSingle(),
    supabase.from("access_requests").select("status").eq("user_id", user.id).maybeSingle(),
  ]);

  const content = membership?.status === "suspended"
    ? {
        icon: Ban, title: "Account suspended", canAsk: false,
        text: <>Your account <b>{user.email}</b> is suspended in {companyName}. Ask an administrator to reactivate it.</>,
      }
    : request?.status === "pending"
      ? {
          icon: Clock, title: "Waiting for approval", canAsk: false,
          text: <>Thank you for signing up. An administrator of {companyName} will check your account <b>{user.email}</b> and
            choose your role. Log in again later, or press &quot;Check again&quot;.</>,
        }
      : request?.status === "rejected"
        ? {
            icon: Ban, title: "Request declined", canAsk: false,
            text: <>An administrator of {companyName} declined access for <b>{user.email}</b>. Contact them if this is a mistake.</>,
          }
        : {
            icon: UserPlus, title: "No access yet", canAsk: true,
            text: <>Your account <b>{user.email}</b> is not a user of {companyName} yet. Ask for access, or open the
              invitation link you received.</>,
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
          {content.canAsk && (
            <form action={askForAccess}><Button type="submit" className="w-full">Ask for access</Button></form>
          )}
          {request?.status === "pending" && (
            // Opening /setup again sends an approved user on to the dashboard.
            <Button asChild className="w-full"><Link href="/dashboard">Check again</Link></Button>
          )}
          <form action={logout}><Button variant="outline" type="submit" className="w-full">Log out</Button></form>
        </CardContent>
      </Card>
    </AuthShell>
  );
}
