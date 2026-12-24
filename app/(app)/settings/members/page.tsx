import { notFound } from "next/navigation";
import { Send, UserPlus } from "lucide-react";
import { ButtonDialog } from "@/components/app/button-dialog";
import { AccessRequestActions } from "@/components/members/access-request-actions";
import { AddUserForm } from "@/components/members/add-user-form";
import { RoleRequestActions } from "@/components/members/role-request-actions";
import { InvitationActions } from "@/components/members/invitation-actions";
import { InviteForm } from "@/components/members/invite-form";
import { MemberActions } from "@/components/members/member-actions";
import { PasswordResetActions } from "@/components/members/password-reset-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { requireOrg } from "@/lib/org";
import { assignableRoles, can, ROLE_LABELS } from "@/lib/permissions";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Users & members" };

export default async function MembersPage() {
  const t = await getT(); // English / Malay (lib/i18n)
  const user = await requireUser();
  const { organization, role } = await requireOrg();
  if (!can(role, "manageMembers")) notFound();

  const supabase = await createClient();
  const [{ data: members }, { data: invitations }, { data: requests }, { data: roleRequests }, { data: resets }] = await Promise.all([
    supabase
      .from("organization_members")
      .select("id, user_id, role, status, job_title, created_at, profile:profiles!organization_members_user_id_fkey(full_name, email)")
      .eq("organization_id", organization.id)
      .order("created_at"),
    supabase
      .from("invitations")
      .select("id, email, role, token, expires_at, created_at")
      .eq("organization_id", organization.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    // People who signed up on /signup by themselves and wait for approval.
    supabase
      .from("access_requests")
      .select("id, full_name, email, created_at")
      .eq("organization_id", organization.id)
      .eq("status", "pending")
      .order("created_at"),
    // Members who ask for another role (from My profile).
    supabase
      .from("role_requests")
      .select("id, user_id, role_before, requested_role, reason, created_at")
      .eq("organization_id", organization.id)
      .eq("status", "pending")
      .order("created_at"),
    // People who pressed "Forgot password?" on the log-in page.
    supabase
      .from("password_reset_requests")
      .select("id, user_id, full_name, email, created_at")
      .eq("organization_id", organization.id)
      .eq("status", "pending")
      .order("created_at"),
  ]);
  // Names of the people asking: taken from the member list above.
  const memberName = new Map((members ?? []).map((m) => [m.user_id, m.profile?.full_name || m.profile?.email || t("Unknown")]));

  const roleOptions = assignableRoles(role);
  const now = new Date();

  return (
    <div className="grid max-w-5xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("Users & members")}</h1>
          <p className="text-muted-foreground">{t("Only administrators can give people access to the system.")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* The two ways to bring someone in, each in a pop-up (keeps this page short). */}
          <ButtonDialog
            trigger={<Button><UserPlus /> {t("Add user")}</Button>}
            title="Add a user"
            description={t('Create a login account for a colleague right now and give them a first password. They can change it later in "My profile".')}
          >
            <AddUserForm roles={roleOptions} />
          </ButtonDialog>
          <ButtonDialog
            trigger={<Button variant="outline"><Send /> {t("Invite by link")}</Button>}
            title="Invite by link"
            description="They create their own password with this exact e-mail address by opening the link. Links expire after 7 days."
          >
            <InviteForm roles={roleOptions} />
          </ButtonDialog>
        </div>
      </div>

      {/* Forgot password: first, because these people cannot log in until you act. */}
      {resets && resets.length > 0 && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {t("Password reset requests")} <Badge>{resets.length}</Badge>
            </CardTitle>
            <CardDescription>
              {t('These people pressed "Forgot password?" on the log-in page. Make sure it is really them (ask in person or call them), set a new password and tell them.')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Name")}</TableHead>
                  <TableHead>{t("Asked")}</TableHead>
                  <TableHead className="text-right">{t("Action")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {resets.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">{r.full_name || "—"}</div>
                      <div className="text-sm text-muted-foreground">{r.email}</div>
                    </TableCell>
                    <TableCell>{formatDate(r.created_at)}</TableCell>
                    <TableCell className="text-right">
                      <PasswordResetActions userId={r.user_id} name={r.full_name || r.email} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* People waiting for approval (the bell in the top bar links here). */}
      {requests && requests.length > 0 && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {t("Waiting for approval")} <Badge>{requests.length}</Badge>
            </CardTitle>
            <CardDescription>
              {t("These people signed up by themselves. They see nothing until you approve them and choose a role.")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Name")}</TableHead>
                  <TableHead>{t("Signed up")}</TableHead>
                  <TableHead className="text-right">{t("Role & decision")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">{r.full_name || "—"}</div>
                      <div className="text-sm text-muted-foreground">{r.email}</div>
                    </TableCell>
                    <TableCell>{formatDate(r.created_at)}</TableCell>
                    <TableCell className="text-right">
                      <AccessRequestActions requestId={r.id} name={r.full_name || r.email} roles={roleOptions} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {roleRequests && roleRequests.length > 0 && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {t("Role change requests")} <Badge>{roleRequests.length}</Badge>
            </CardTitle>
            <CardDescription>{t("Members asking for a different role. Approving changes their role straight away.")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Name")}</TableHead>
                  <TableHead>{t("Now")}</TableHead>
                  <TableHead>{t("Asks for")}</TableHead>
                  <TableHead>{t("Reason")}</TableHead>
                  <TableHead className="text-right">{t("Decision")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roleRequests.map((r) => {
                  const name = memberName.get(r.user_id) ?? t("Unknown");
                  return (
                    <TableRow key={r.id}>
                      <TableCell>
                        <div className="font-medium">{name}</div>
                        <div className="text-xs text-muted-foreground">{formatDate(r.created_at)}</div>
                      </TableCell>
                      <TableCell>{t(ROLE_LABELS[r.role_before])}</TableCell>
                      <TableCell className="font-medium">{t(ROLE_LABELS[r.requested_role])}</TableCell>
                      <TableCell className="max-w-64 text-sm whitespace-normal">{r.reason || "—"}</TableCell>
                      <TableCell className="text-right">
                        <RoleRequestActions requestId={r.id} name={name} roleLabel={t(ROLE_LABELS[r.requested_role])} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {invitations && invitations.length > 0 && (
        <Card>
          <CardHeader><CardTitle>{t("Pending invitations")}</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("E-mail")}</TableHead>
                  <TableHead>{t("Role")}</TableHead>
                  <TableHead>{t("Expires")}</TableHead>
                  <TableHead className="text-right">{t("Actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invitations.map((inv) => {
                  const expired = new Date(inv.expires_at) < now;
                  return (
                    <TableRow key={inv.id}>
                      <TableCell>{inv.email}</TableCell>
                      <TableCell>{t(ROLE_LABELS[inv.role])}</TableCell>
                      <TableCell>
                        {expired
                          ? <Badge variant="destructive">{t("Expired")}</Badge>
                          : formatDate(inv.expires_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <InvitationActions invitationId={inv.id} link={siteUrl(`/invite/${inv.token}`)} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t("Members ({n})", { n: members?.length ?? 0 })}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Name")}</TableHead>
                <TableHead>{t("Status")}</TableHead>
                <TableHead>{t("Joined")}</TableHead>
                <TableHead className="text-right">{t("Role & actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members?.map((m) => {
                const isSelf = m.user_id === user.id;
                // Nobody changes their own role here (use "My profile").
                const canManage = !isSelf;
                return (
                  <TableRow key={m.id}>
                    <TableCell>
                      <div className="font-medium">
                        {m.profile?.full_name || "—"} {isSelf && <span className="text-muted-foreground">{t("(you)")}</span>}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {m.profile?.email}{m.job_title && ` · ${m.job_title}`}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={m.status === "active" ? "secondary" : "destructive"}>
                        {t(m.status === "active" ? "Active" : "Suspended")}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatDate(m.created_at)}</TableCell>
                    <TableCell className="text-right">
                      <MemberActions
                        memberId={m.id}
                        role={m.role}
                        status={m.status}
                        isSelf={isSelf}
                        canManage={canManage}
                        roleOptions={roleOptions}
                        fullName={m.profile?.full_name ?? ""}
                        email={m.profile?.email ?? ""}
                        jobTitle={m.job_title ?? ""}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
