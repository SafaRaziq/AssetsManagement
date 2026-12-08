import { ChangePasswordForm, ProfileForm } from "@/components/profile/profile-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { requireOrg } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "My profile" };

/**
 * Settings page every user has: change your own name and password, and see the
 * staff record (employee) linked to your login in this organization, if any.
 */
export default async function ProfilePage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles").select("full_name, email").eq("id", user.id).single();

  // RLS lets everyone read their OWN employee record. Only an admin or ICT
  // Officer can change it (Master data → Employees).
  const { organization } = await requireOrg();
  const { data: employee } = await supabase
    .from("employees")
    .select("full_name, staff_no, email, phone, job_title, department:departments(name), location:locations(name)")
    .eq("organization_id", organization.id)
    .eq("user_id", user.id)
    .maybeSingle();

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
          <CardTitle>My staff information</CardTitle>
          <CardDescription>
            Your record in {organization.name}. Ask an administrator or ICT Officer if something is wrong.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {employee ? (
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[160px_1fr]">
              {([
                ["Name", employee.full_name],
                ["Staff no.", employee.staff_no],
                ["Job title", employee.job_title],
                ["Department", employee.department?.name],
                ["Location", employee.location?.name],
                ["E-mail", employee.email],
                ["Phone", employee.phone],
              ] as const).map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="text-sm">{value || "—"}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">Your login is not linked to a staff record in this organization.</p>
          )}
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
