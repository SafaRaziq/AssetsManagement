import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/signup-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser, safeNextPath } from "@/lib/auth";
import { getCompanyInfo } from "@/lib/org";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Sign up" };

/**
 * Three kinds of sign-up (the Server Action signUp() handles each one):
 * 1. The company is not set up yet: this first user sets it up and becomes Administrator.
 * 2. They came from an invitation link (next=/invite/...): they accept it and get its role.
 * 3. Anyone else: joins the company straight away as Staff (no approval needed);
 *    an Administrator can change the role later.
 * There is never a confirmation e-mail.
 */
export default async function SignUpPage({ searchParams }: PageProps<"/signup">) {
  const { next, email } = await searchParams;
  if (await getCurrentUser()) redirect(safeNextPath(next));
  const company = await getCompanyInfo();
  const t = await getT();
  const fromInvite = typeof next === "string" && next.startsWith("/invite/");

  const text = !company.isSetUp
    ? { title: t("Create the administrator account"), description: t("First time here: create your account, then set up your company.") }
    : fromInvite
      ? { title: t("Create your account"), description: t("Then accept your invitation to {company}.", { company: company.name ?? "" }) }
      : { title: t("Create your account"), description: t("Join {company} and start right away. You begin as Staff; an administrator can change your role.", { company: company.name ?? "" }) };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <SignUpForm
          next={typeof next === "string" ? next : undefined}
          email={typeof email === "string" ? email : undefined}
        />
      </CardContent>
    </Card>
  );
}
