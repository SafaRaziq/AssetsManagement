import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/signup-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser, safeNextPath } from "@/lib/auth";

export const metadata = { title: "Sign up" };

export default async function SignUpPage({ searchParams }: PageProps<"/signup">) {
  const { next, email } = await searchParams;
  if (await getCurrentUser()) redirect(safeNextPath(next));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create your account</CardTitle>
        <CardDescription>
          Then create your company&apos;s workspace or join one you were invited to.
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
