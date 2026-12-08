import Link from "next/link";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/signup-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser, safeNextPath } from "@/lib/auth";
import { getCompanyInfo } from "@/lib/org";

export const metadata = { title: "Sign up" };

/**
 * Sign-up is only for (1) the very first user, who then sets up the company, and
 * (2) people who open an invitation link (next=/invite/...). The server action
 * checks this again, so changing the URL doesn't help.
 */
export default async function SignUpPage({ searchParams }: PageProps<"/signup">) {
  const { next, email } = await searchParams;
  if (await getCurrentUser()) redirect(safeNextPath(next));
  const company = await getCompanyInfo();
  const fromInvite = typeof next === "string" && next.startsWith("/invite/");

  if (company.isSetUp && !fromInvite) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Accounts are created by your administrator</CardTitle>
          <CardDescription>
            Ask an administrator of {company.name} to add you, or open the invitation link you received.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full"><Link href="/login">Back to log in</Link></Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{company.isSetUp ? "Create your account" : "Create the administrator account"}</CardTitle>
        <CardDescription>
          {company.isSetUp
            ? `Then accept your invitation to ${company.name}.`
            : "First time here: create your account, then set up your company."}
        </CardDescription>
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
