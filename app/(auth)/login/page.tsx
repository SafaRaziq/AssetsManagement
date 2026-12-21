import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser, safeNextPath } from "@/lib/auth";
import { getCompanyInfo } from "@/lib/org";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, email } = await searchParams;
  if (await getCurrentUser()) redirect(safeNextPath(next));
  const company = await getCompanyInfo();
  const t = await getT();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Log in")}</CardTitle>
        <CardDescription>
          {company.name ? t("Sign in to {company}.", { company: company.name }) : t("Welcome. Enter your e-mail and password.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm
          next={typeof next === "string" ? next : undefined}
          email={typeof email === "string" ? email : undefined}
          companySetUp={company.isSetUp}
        />
      </CardContent>
    </Card>
  );
}
