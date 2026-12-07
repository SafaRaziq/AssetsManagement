import { ChangePasswordForm, ProfileForm } from "@/components/profile/profile-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "My profile" };

/** Settings page every user has: change your own name and password. */
export default async function ProfilePage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles").select("full_name, email").eq("id", user.id).single();

  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="text-2xl font-semibold">My profile</h1>

      <Card>
        <CardHeader>
          <CardTitle>Account details</CardTitle>
          <CardDescription>This name is shown to other members of your organizations.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm fullName={profile?.full_name ?? ""} email={profile?.email ?? user.email ?? ""} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>Minimum 8 characters. You stay logged in after changing it.</CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
