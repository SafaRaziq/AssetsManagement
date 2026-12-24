import { redirect } from "next/navigation";
import { Ban, UserPlus } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { joinCompany, setupCompany } from "@/app/setup/actions";
import { AuthShell } from "@/components/brand/auth-shell";
import { OrganizationForm } from "@/components/organization/organization-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";
import { getCompanyInfo, getCurrentOrg } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Set up" };

/**
 * Logged-in users who are not active members of the company end up here.
 * - The company is not set up yet (brand-new installation): set it up now;
 *   this first user becomes the Administrator.
 * - The company exists: sign-up normally joins them straight away, so they only
 *   land here when they are suspended, were declined earlier, or are not a
 *   member yet (then they can press "Join" — no approval needed).
 */
export default async function SetupPage() {
  const t = await getT(); // English / Malay (lib/i18n)
  const user = await requireUser();
  if (await getCurrentOrg()) redirect("/dashboard");
  const company = await getCompanyInfo();
  const companyName = company.name ?? APP_NAME;

  if (!company.isSetUp) {
    return (
      <AuthShell companyName={companyName} color={company.brandColor}>
        <Card>
          <CardHeader>
            <CardTitle>{t("Set up your company")}</CardTitle>
            <CardDescription>
              {t("This is done once. You become the Administrator and can add your colleagues afterwards.")}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <OrganizationForm action={setupCompany} submitLabel="Set up company" />
            <form action={logout} className="flex justify-end">
              <Button variant="ghost" type="submit">{t("Log out")}</Button>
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
        icon: Ban, title: t("Account suspended"), canAsk: false,
        text: t("Your account {email} is suspended in {company}. Ask an administrator to reactivate it.", { email: user.email ?? "", company: companyName }),
      }
    : request?.status === "rejected"
      ? {
          icon: Ban, title: t("Access declined"), canAsk: false,
          text: t("An administrator of {company} declined access for {email}. Contact them if this is a mistake.", { email: user.email ?? "", company: companyName }),
        }
      : {
          icon: UserPlus, title: t("Join {company}", { company: companyName }), canAsk: true,
          text: t("Your account {email} is not a user of {company} yet. Join now: you start as Staff and an administrator can change your role later.", { email: user.email ?? "", company: companyName }),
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
            <form action={joinCompany}><Button type="submit" className="w-full">{t("Join {company}", { company: companyName })}</Button></form>
          )}
          <form action={logout}><Button variant="outline" type="submit" className="w-full">{t("Log out")}</Button></form>
        </CardContent>
      </Card>
    </AuthShell>
  );
}
