import { notFound } from "next/navigation";
import { AccessRequestActions } from "@/components/members/access-request-actions";
import { AddUserForm } from "@/components/members/add-user-form";
import { InvitationActions } from "@/components/members/invitation-actions";
import { InviteForm } from "@/components/members/invite-form";
import { MemberActions } from "@/components/members/member-actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { requireOrg } from "@/lib/org";
import { assignableRoles, can, ROLE_LABELS } from "@/lib/permissions";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Users & members" };

export default async function MembersPage() {
  const user = await requireUser();
  const { organization, role } = await requireOrg();
  if (!can(role, "manageMembers")) notFound();

  const supabase = await createClient();
  const [{ data: members }, { data: invitations }, { data: requests }] = await Promise.all([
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
  ]);

  const roleOptions = assignableRoles(role);
  const now = new Date();

  return (
    <div className="grid max-w-5xl gap-6">
      <h1 className="text-2xl font-semibold">Users & members</h1>

      {requests && requests.length > 0 && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              Access requests <Badge>{requests.length}</Badge>
            </CardTitle>
            <CardDescription>
              These people signed up by themselves. They see nothing until you approve them and choose a role.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Requested</TableHead>
                  <TableHead className="text-right">Role & decision</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">{r.full_name || "—"}</div>
                      <div className="text-sm text-muted-foreground">{r.email}</div>
                    </TableCell>
                    <TableCell>{new Date(r.created_at).toLocaleDateString()}</TableCell>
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

      <Card>
        <CardHeader>
          <CardTitle>Add a user</CardTitle>
          <CardDescription>
            Create a login account for a colleague right now and give them a first password.
            They can change it later in &quot;My profile&quot;.
          </CardDescription>
        </CardHeader>
        <CardContent><AddUserForm roles={roleOptions} /></CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Or invite by link</CardTitle>
          <CardDescription>
            They must sign up (or log in) with this exact e-mail address and open the invitation link.
            Links expire after 7 days.
          </CardDescription>
        </CardHeader>
        <CardContent><InviteForm roles={roleOptions} /></CardContent>
      </Card>

      {invitations && invitations.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Pending invitations</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invitations.map((inv) => {
                  const expired = new Date(inv.expires_at) < now;
                  return (
                    <TableRow key={inv.id}>
                      <TableCell>{inv.email}</TableCell>
                      <TableCell>{ROLE_LABELS[inv.role]}</TableCell>
                      <TableCell>
                        {expired
                          ? <Badge variant="destructive">Expired</Badge>
                          : new Date(inv.expires_at).toLocaleDateString()}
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
          <CardTitle>Members ({members?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="text-right">Role & actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members?.map((m) => {
                const isSelf = m.user_id === user.id;
                // Admins cannot manage Owners; nobody changes their own role here.
                const canManage = !isSelf && (role === "owner" || m.role !== "owner");
                return (
                  <TableRow key={m.id}>
                    <TableCell>
                      <div className="font-medium">
                        {m.profile?.full_name || "—"} {isSelf && <span className="text-muted-foreground">(you)</span>}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {m.profile?.email}{m.job_title && ` · ${m.job_title}`}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={m.status === "active" ? "secondary" : "destructive"}>
                        {m.status === "active" ? "Active" : "Suspended"}
                      </Badge>
                    </TableCell>
                    <TableCell>{new Date(m.created_at).toLocaleDateString()}</TableCell>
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
