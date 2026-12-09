import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/signup-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser, safeNextPath } from "@/lib/auth";
import { getCompanyInfo } from "@/lib/org";

export const metadata = { title: "Sign up" };

/**
 * Anyone may create an account here. What happens next depends on the situation:
 * 1. The company is not set up yet: this first user sets it up and becomes Administrator.
 * 2. They came from an invitation link (next=/invite/...): they accept it and get its role.
 * 3. Otherwise: the account asks for access and waits until an Administrator approves it
 *    (Users & members → Access requests). Until then it sees NO company data.
 */
export default async function SignUpPage({ searchParams }: PageProps<"/signup">) {
  const { next, email } = await searchParams;
  if (await getCurrentUser()) redirect(safeNextPath(next));
  const company = await getCompanyInfo();
  const fromInvite = typeof next === "string" && next.startsWith("/invite/");

  const text = !company.isSetUp
    ? { title: "Create the administrator account", description: "First time here: create your account, then set up your company." }
    : fromInvite
      ? { title: "Create your account", description: `Then accept your invitation to ${company.name}.` }
      : {
          title: "Create your account",
          description: `An administrator of ${company.name} will approve your account and choose your role. You can log in straight away to check.`,
        };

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
