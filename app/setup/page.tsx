import Link from "next/link";
import { redirect } from "next/navigation";
import { Ban, Hourglass, UserPlus } from "lucide-react";
import { logout, requestAccess } from "@/app/(auth)/actions";
import { setupCompany } from "@/app/setup/actions";
import { AuthShell } from "@/components/brand/auth-shell";
import { OrganizationForm } from "@/components/organization/organization-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";
import { formatDate } from "@/lib/format";
import { getCompanyInfo, getCurrentOrg } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Set up" };

/**
 * Logged-in users who are not active members of the company end up here.
 * - The company is not set up yet (brand-new installation): set it up now;
 *   this first user becomes the Administrator (Owner).
 * - The company exists: show where their access stands:
 *     waiting for approval · declined · suspended · no request yet (button).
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
    supabase.from("access_requests").select("status, created_at").eq("user_id", user.id).maybeSingle(),
  ]);

  // What to show. An "approved" request without membership means the user was
  // removed later: they may ask again, like someone without a request.
  const view = membership?.status === "suspended" ? "suspended"
    : request?.status === "pending" ? "pending"
    : request?.status === "rejected" ? "rejected"
    : "none";

  const content = {
    pending: {
      icon: Hourglass, title: "Waiting for approval",
      text: <>Your account <b>{user.email}</b> was sent to the administrators of {companyName}
        {request && <> on {formatDate(request.created_at)}</>}. Once they approve it and
        choose your role, you get access. Check back later.</>,
    },
    rejected: {
      icon: Ban, title: "Request declined",
      text: <>An administrator of {companyName} declined access for <b>{user.email}</b>. If you think this is a
        mistake, contact them directly.</>,
    },
    suspended: {
      icon: Ban, title: "Account suspended",
      text: <>Your account <b>{user.email}</b> is suspended in {companyName}. Ask an administrator to reactivate it.</>,
    },
    none: {
      icon: UserPlus, title: "No access yet",
      text: <>Your account <b>{user.email}</b> is not a user of {companyName} yet. Ask the administrators for
        access, or open the invitation link you received.</>,
    },
  }[view];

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
          {view === "none" && (
            <form action={requestAccess}><Button type="submit" className="w-full">Request access</Button></form>
          )}
          {view === "pending" && (
            // Opening /dashboard sends them back here until they are approved.
            <Button asChild className="w-full"><Link href="/dashboard">Check again</Link></Button>
          )}
          <form action={logout}><Button variant="outline" type="submit" className="w-full">Log out</Button></form>
        </CardContent>
      </Card>
    </AuthShell>
  );
}
