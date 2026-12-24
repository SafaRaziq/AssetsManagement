import { Clock } from "lucide-react";
import { ChangePasswordForm, ProfileForm } from "@/components/profile/profile-forms";
import { RegisterEmployeeForm, RoleRequestForm } from "@/components/profile/self-service-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { buildLocationTree } from "@/lib/locations";
import { requireOrg } from "@/lib/org";
import { ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS, can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "My profile" };

/**
 * Settings page every user has: change your own name and password, see the
 * staff record (employee) linked to your login, or register one yourself if
 * there is none, and ask an Administrator for a different role.
 */
export default async function ProfilePage() {
  const t = await getT(); // English / Malay (lib/i18n)
  const user = await requireUser();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles").select("full_name, email").eq("id", user.id).single();

  // RLS lets everyone read their OWN employee record. Only an admin or ICT
  // Officer can change it (Master data → Employees).
  const { organization, role } = await requireOrg();
  const [{ data: employee }, { data: lastRequest }] = await Promise.all([
    supabase
      .from("employees")
      .select("full_name, staff_no, email, phone, job_title, department:departments(name), location:locations(name)")
      .eq("organization_id", organization.id)
      .eq("user_id", user.id)
      .maybeSingle(),
    // My latest role request (waiting, or the last answer).
    supabase
      .from("role_requests")
      .select("requested_role, status, created_at, decided_at, decision_note")
      .eq("organization_id", organization.id)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  // No staff record yet: load the choices for "Register me as staff".
  let choices: { departments: { value: string; label: string }[]; locations: { value: string; label: string }[] } | null = null;
  if (!employee) {
    const [{ data: departments }, { data: locations }] = await Promise.all([
      supabase.from("departments").select("id, name").eq("organization_id", organization.id).eq("is_active", true).order("name"),
      supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organization.id),
    ]);
    choices = {
      departments: (departments ?? []).map((d) => ({ value: d.id, label: d.name })),
      locations: buildLocationTree(locations ?? []).filter((l) => l.is_active).map((l) => ({ value: l.id, label: l.path })),
    };
  }

  // Administrators change roles themselves; everyone else may ask for any other role.
  const isAdministrator = can(role, "manageMembers");
  const waiting = lastRequest?.status === "pending";
  const askable = ROLES.filter((r) => r !== role);

  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="text-2xl font-semibold">{t("My profile")}</h1>

      <Card>
        <CardHeader>
          <CardTitle>{t("Account details")}</CardTitle>
          <CardDescription>{t("This name is shown to your colleagues in the system.")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm fullName={profile?.full_name ?? ""} email={profile?.email ?? user.email ?? ""} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("My staff information")}</CardTitle>
          <CardDescription>
            {t("Your record in {company}. Ask an administrator or ICT Officer if something is wrong.", { company: organization.name })}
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
                  <dt className="text-sm text-muted-foreground">{t(label)}</dt>
                  <dd className="text-sm">{value || "—"}</dd>
                </div>
              ))}
            </dl>
          ) : (
            choices && (
              <div className="grid gap-4">
                <p className="text-sm text-muted-foreground">
                  {t("You have no staff record yet. Fill this in once: you then appear in the staff list and assets can be assigned to you. The ICT Officer adds your staff number.")}
                </p>
                <RegisterEmployeeForm fullName={profile?.full_name ?? ""} {...choices} />
              </div>
            )
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("My role")}</CardTitle>
          <CardDescription>{t("What you can do in the system.")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div>
            <Badge variant="secondary">{t(ROLE_LABELS[role])}</Badge>
            <p className="mt-2 text-sm text-muted-foreground">{t(ROLE_DESCRIPTIONS[role])}</p>
          </div>

          {/* The last answer to a request (approved / declined), if there was one. */}
          {lastRequest && !waiting && (
            <p className="text-sm text-muted-foreground">
              {t(lastRequest.status === "approved" ? "Your request for {role} was approved" : "Your request for {role} was declined", { role: t(ROLE_LABELS[lastRequest.requested_role]) })}
              {lastRequest.decided_at && <> {t("on {date}", { date: formatDate(lastRequest.decided_at) })}</>}.
              {lastRequest.decision_note && <> {t("Note: {note}", { note: lastRequest.decision_note })}</>}
            </p>
          )}

          {isAdministrator ? (
            <p className="text-sm text-muted-foreground">{t("Administrators change roles on Users & members.")}</p>
          ) : waiting ? (
            <p className="flex items-center gap-2 rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
              <Clock className="size-4 shrink-0" />
              {t("You asked to become {role} on {date}. Waiting for an Administrator.", { role: t(ROLE_LABELS[lastRequest.requested_role]), date: formatDate(lastRequest.created_at) })}
            </p>
          ) : (
            <div className="grid gap-2 border-t pt-4">
              <h3 className="text-sm font-medium">{t("Request a different role")}</h3>
              <RoleRequestForm roles={askable} />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("Change password")}</CardTitle>
          <CardDescription>{t("Minimum 8 characters. You stay logged in after changing it.")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
