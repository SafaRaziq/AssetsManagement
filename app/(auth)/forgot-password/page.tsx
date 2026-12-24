import { redirect } from "next/navigation";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Forgot password" };

/**
 * /forgot-password (public): the person types their e-mail and an Administrator
 * is asked to set a new password for them (no e-mail is sent by the system).
 * Someone who is already logged in changes their password in My profile instead.
 */
export default async function ForgotPasswordPage() {
  if (await getCurrentUser()) redirect("/settings/profile");
  const t = await getT();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Forgot password?")}</CardTitle>
        <CardDescription>
          {t("Type the e-mail you log in with. An Administrator will set a new password and give it to you.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ForgotPasswordForm />
      </CardContent>
    </Card>
  );
}
