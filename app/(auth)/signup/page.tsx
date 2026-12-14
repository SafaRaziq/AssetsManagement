import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/signup-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser, safeNextPath } from "@/lib/auth";
import { getCompanyInfo } from "@/lib/org";

export const metadata = { title: "Sign up" };

/**
 * Three kinds of sign-up (the Server Action signUp() handles each one):
 * 1. The company is not set up yet: this first user sets it up and becomes Administrator.
 * 2. They came from an invitation link (next=/invite/...): they accept it and get its role.
 * 3. Anyone else: the account waits until an Administrator approves it and chooses a role.
 * There is never a confirmation e-mail.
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
      : { title: "Request an account", description: `An administrator of ${company.name} approves new accounts. You can use the system as soon as they do.` };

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
          submitLabel={company.isSetUp && !fromInvite ? "Request account" : "Create account"}
        />
      </CardContent>
    </Card>
  );
}
