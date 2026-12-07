import { deleteEmployee } from "@/app/(app)/master-data/actions";
import { DeleteButton } from "@/components/master-data/delete-button";
import { EmployeeDialog } from "@/components/master-data/employee-dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { buildLocationTree } from "@/lib/locations";
import { activeLabel, requireMasterDataAccess } from "@/lib/master-data";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Employees" };

/**
 * Employees: the people who can hold assets. Most of them never log in, so
 * they are a separate list from "Users & members" (login accounts). A login
 * can be linked to an employee so that person sees their own assets.
 */
export default async function EmployeesPage() {
  const { organization } = await requireMasterDataAccess();
  const supabase = await createClient();

  const [{ data: employees }, { data: departments }, { data: locations }, { data: members }] = await Promise.all([
    supabase.from("employees")
      .select("id, full_name, staff_no, email, phone, job_title, department_id, location_id, user_id, is_active, department:departments(name)")
      .eq("organization_id", organization.id)
      .order("full_name"),
    supabase.from("departments").select("id, name").eq("organization_id", organization.id).eq("is_active", true).order("name"),
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organization.id),
    supabase.from("organization_members")
      .select("user_id, profile:profiles!organization_members_user_id_fkey(full_name, email)")
      .eq("organization_id", organization.id),
  ]);

  const tree = buildLocationTree(locations ?? []);
  const locationPath = new Map(tree.map((l) => [l.id, l.path]));
  const options = {
    departments: (departments ?? []).map((d) => ({ value: d.id, label: d.name })),
    locations: tree.filter((l) => l.is_active).map((l) => ({ value: l.id, label: l.path })),
    logins: (members ?? []).map((m) => ({
      value: m.user_id,
      label: m.profile?.full_name ? `${m.profile.full_name} (${m.profile.email})` : (m.profile?.email ?? "Unknown"),
    })),
  };
  const loginName = new Map(options.logins.map((l) => [l.value, l.label]));

  return (
    <div className="grid max-w-6xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Employees</h1>
          <p className="text-muted-foreground">People who can hold assets. They don&apos;t need a login.</p>
        </div>
        <EmployeeDialog {...options} />
      </div>

      <Card>
        <CardContent>
          {employees?.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Job title</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Login</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>
                      <div className="font-medium">{e.full_name}</div>
                      <div className="text-xs text-muted-foreground">{[e.staff_no, e.email, e.phone].filter(Boolean).join(" · ")}</div>
                    </TableCell>
                    <TableCell>{e.job_title ?? "—"}</TableCell>
                    <TableCell>{e.department?.name ?? "—"}</TableCell>
                    <TableCell className="max-w-48 truncate">{locationPath.get(e.location_id ?? "") ?? "—"}</TableCell>
                    <TableCell className="max-w-48 truncate text-sm">{e.user_id ? loginName.get(e.user_id) : "—"}</TableCell>
                    <TableCell>
                      <Badge variant={e.is_active ? "secondary" : "outline"}>{activeLabel(e.is_active)}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-start justify-end gap-2">
                        <EmployeeDialog employee={e} {...options} />
                        <DeleteButton action={deleteEmployee.bind(null, e.id)} confirmMessage={`Delete ${e.full_name}?`} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="py-8 text-center text-muted-foreground">No employees yet. Add the people who hold assets.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
