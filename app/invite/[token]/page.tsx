import Link from "next/link";
import { logout } from "@/app/(auth)/actions";
import { AuthShell } from "@/components/brand/auth-shell";
import { AcceptInviteForm } from "@/components/members/accept-invite-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";
import { getCompanyInfo } from "@/lib/org";
import { ROLE_LABELS } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Invitation" };

/** Public page: anyone with the link can see who invited them; joining requires login. */
export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const t = await getT(); // English / Malay (lib/i18n)
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_invitation", { p_token: token });
  const invite = data?.[0];
  const user = await getCurrentUser();
  const here = `/invite/${token}`;

  let body: React.ReactNode;
  if (!invite) {
    body = <p className="text-muted-foreground">{t("This invitation link is not valid.")}</p>;
  } else if (invite.status !== "pending") {
    body = <p className="text-muted-foreground">{t("This invitation is {status}. Ask your admin for a new one.", { status: t(invite.status) })}</p>;
  } else if (!user) {
    const q = `next=${encodeURIComponent(here)}&email=${encodeURIComponent(invite.email)}`;
    body = (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          {t("Create an account (or log in) with {email} to accept.", { email: invite.email })}
        </p>
        <Button asChild><Link href={`/signup?${q}`}>{t("Sign up")}</Link></Button>
        <Button variant="outline" asChild><Link href={`/login?${q}`}>{t("I already have an account")}</Link></Button>
      </div>
    );
  } else if (user.email?.toLowerCase() !== invite.email) {
    body = (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          {t("You are logged in as {me}, but this invitation is for {email}.", { me: user.email ?? "", email: invite.email })}
        </p>
        <form action={logout}><input type="hidden" name="next" value={here} /><Button variant="outline" className="w-full" type="submit">{t("Log out and switch account")}</Button></form>
      </div>
    );
  } else {
    body = <AcceptInviteForm token={token} />;
  }

  const company = await getCompanyInfo();
  return (
    <AuthShell companyName={company.name ?? APP_NAME} color={company.brandColor}>
      <Card>
        <CardHeader>
          <CardTitle>{invite ? t("Join {company}", { company: invite.organization_name }) : t("Invitation")}</CardTitle>
          {invite && invite.status === "pending" && (
            <CardDescription>
              {t("{name} invited you to join as {role}.", { name: invite.invited_by_name || t("An administrator"), role: t(ROLE_LABELS[invite.role]) })}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>{body}</CardContent>
      </Card>
    </AuthShell>
  );
}
