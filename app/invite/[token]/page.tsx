import Link from "next/link";
import { Boxes } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { AcceptInviteForm } from "@/components/members/accept-invite-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";
import { ROLE_LABELS } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Invitation" };

/** Public page: anyone with the link can see who invited them; joining requires login. */
export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_invitation", { p_token: token });
  const invite = data?.[0];
  const user = await getCurrentUser();
  const here = `/invite/${token}`;

  let body: React.ReactNode;
  if (!invite) {
    body = <p className="text-muted-foreground">This invitation link is not valid.</p>;
  } else if (invite.status !== "pending") {
    body = <p className="text-muted-foreground">This invitation is {invite.status}. Ask your admin for a new one.</p>;
  } else if (!user) {
    const q = `next=${encodeURIComponent(here)}&email=${encodeURIComponent(invite.email)}`;
    body = (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          Create an account (or log in) with <b>{invite.email}</b> to accept.
        </p>
        <Button asChild><Link href={`/signup?${q}`}>Sign up</Link></Button>
        <Button variant="outline" asChild><Link href={`/login?${q}`}>I already have an account</Link></Button>
      </div>
    );
  } else if (user.email?.toLowerCase() !== invite.email) {
    body = (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          You are logged in as <b>{user.email}</b>, but this invitation is for <b>{invite.email}</b>.
        </p>
        <form action={logout}><input type="hidden" name="next" value={here} /><Button variant="outline" className="w-full" type="submit">Log out and switch account</Button></form>
      </div>
    );
  } else {
    body = <AcceptInviteForm token={token} />;
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-muted/40 p-6">
      <div className="flex items-center gap-2 text-xl font-semibold"><Boxes className="size-6" /> {APP_NAME}</div>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{invite ? `Join ${invite.organization_name}` : "Invitation"}</CardTitle>
          {invite && invite.status === "pending" && (
            <CardDescription>
              {invite.invited_by_name || "An administrator"} invited you to join as{" "}
              <b>{ROLE_LABELS[invite.role]}</b>.
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>{body}</CardContent>
      </Card>
    </main>
  );
}
