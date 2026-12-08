import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser, safeNextPath } from "@/lib/auth";
import { getCompanyInfo } from "@/lib/org";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, email } = await searchParams;
  if (await getCurrentUser()) redirect(safeNextPath(next));
  const company = await getCompanyInfo();
  const fromInvite = typeof next === "string" && next.startsWith("/invite/");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Log in</CardTitle>
        <CardDescription>
          {company.name ? `Sign in to ${company.name}.` : "Welcome. Enter your e-mail and password."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm
          next={typeof next === "string" ? next : undefined}
          email={typeof email === "string" ? email : undefined}
          canSignUp={!company.isSetUp || fromInvite}
        />
      </CardContent>
    </Card>
  );
}
