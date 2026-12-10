import Link from "next/link";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/signup-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser, safeNextPath } from "@/lib/auth";
import { getCompanyInfo } from "@/lib/org";

export const metadata = { title: "Sign up" };

/**
 * Creating an account is only possible in two cases:
 * 1. The company is not set up yet: this first user sets it up and becomes Administrator.
 * 2. They came from an invitation link (next=/invite/...): they accept it and get its role.
 * Everyone else is added by an Administrator (Users & members → Add user / invite).
 * The Server Action checks this again, so changing the URL does not help.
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
          <CardTitle>Ask your administrator</CardTitle>
          <CardDescription>
            Accounts for {company.name} are created by an administrator. Ask them to add you, or to send you an
            invitation link.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full"><Link href="/login">Back to log in</Link></Button>
        </CardContent>
      </Card>
    );
  }

  const text = !company.isSetUp
    ? { title: "Create the administrator account", description: "First time here: create your account, then set up your company." }
    : { title: "Create your account", description: `Then accept your invitation to ${company.name}.` };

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
